import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import pool from '../db.js'

export const CHAT_UPLOAD_MAX_BYTES =
  parsePositiveNumber(process.env.PLATFORM_CHAT_UPLOAD_MAX_BYTES, 10 * 1024 * 1024)

export const CHAT_UPLOAD_MIME_TYPES = new Map([
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['image/webp', 'webp'],
  ['image/gif', 'gif'],
])

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const CHAT_UPLOAD_ROOT_DIR = process.env.PLATFORM_CHAT_UPLOAD_DIR
  ? path.resolve(process.env.PLATFORM_CHAT_UPLOAD_DIR)
  : path.resolve(process.cwd(), 'uploads', 'platform-chat')

function parsePositiveNumber(value, fallback) {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

function createChatError(code, message, status = 400) {
  const err = new Error(message)
  err.code = code
  err.status = status
  return err
}

function trimString(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function assertUuid(value, code, message, status = 400) {
  const nextValue = trimString(value)

  if (!UUID_PATTERN.test(nextValue)) {
    throw createChatError(code, message, status)
  }

  return nextValue
}

function mapChatChannelRow(row) {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    createdAt: row.created_at || null,
  }
}

function getAttachmentUrl(attachmentId) {
  return `/api/admin/chat/attachments/${encodeURIComponent(attachmentId)}`
}

function mapChatAttachmentRow(row) {
  return {
    id: row.id,
    messageId: row.message_id,
    originalName: row.original_name,
    mimeType: row.mime_type,
    fileSize: Number(row.file_size) || 0,
    url: getAttachmentUrl(row.id),
    createdAt: row.created_at || null,
  }
}

function mapChatMessageRow(row, attachments = []) {
  return {
    id: row.id,
    channelId: row.channel_id,
    authorProfileId: row.author_profile_id,
    authorUsername: row.author_username,
    body: row.body || '',
    parentMessageId: row.parent_message_id || null,
    isPinned: row.is_pinned === true,
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
    attachments,
    thread: {
      replyCount: Number(row.reply_count) || 0,
      latestReplyAt: row.latest_reply_at || null,
    },
  }
}

function getAdminProfileId(admin) {
  return (
    trimString(admin?.id) ||
    trimString(admin?.profileId) ||
    trimString(admin?.sub) ||
    trimString(admin?.username)
  )
}

function getAdminUsername(admin) {
  return trimString(admin?.username) || trimString(admin?.email) || 'admin'
}

function sanitizeUploadName(value) {
  const baseName = path.basename(trimString(value) || 'chat-image')
  const sanitized = baseName.replace(/[^a-zA-Z0-9._-]+/g, '-').slice(0, 120)

  return sanitized || 'chat-image'
}

function getRelativeStoragePath(messageId, filename) {
  return path.join('attachments', messageId, filename)
}

function getAbsoluteStoragePath(storagePath) {
  const absolutePath = path.resolve(CHAT_UPLOAD_ROOT_DIR, storagePath)
  const relativePath = path.relative(CHAT_UPLOAD_ROOT_DIR, absolutePath)

  if (relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
    throw createChatError(
      'CHAT_ATTACHMENT_PATH_INVALID',
      'Attachment path is invalid',
      404
    )
  }

  return absolutePath
}

async function assertChatChannel(channelId) {
  const nextChannelId = assertUuid(
    channelId,
    'CHAT_CHANNEL_REQUIRED',
    'Chat channel is required'
  )
  const { rows } = await pool.query(
    `
      SELECT id, slug, name, created_at
      FROM public.platform_chat_channels
      WHERE id = $1
      LIMIT 1
    `,
    [nextChannelId]
  )

  if (!rows[0]) {
    throw createChatError('CHAT_CHANNEL_NOT_FOUND', 'Chat channel not found', 404)
  }

  return mapChatChannelRow(rows[0])
}

async function loadMessageForAttachment(messageId) {
  const nextMessageId = assertUuid(
    messageId,
    'CHAT_MESSAGE_REQUIRED',
    'Chat message is required'
  )
  const { rows } = await pool.query(
    `
      SELECT id
      FROM public.platform_chat_messages
      WHERE id = $1
      LIMIT 1
    `,
    [nextMessageId]
  )

  if (!rows[0]) {
    throw createChatError('CHAT_MESSAGE_NOT_FOUND', 'Chat message not found', 404)
  }

  return rows[0]
}

export async function listChatChannels() {
  const { rows } = await pool.query(
    `
      SELECT id, slug, name, created_at
      FROM public.platform_chat_channels
      ORDER BY
        CASE slug
          WHEN 'general' THEN 1
          WHEN 'frontend' THEN 2
          WHEN 'backend' THEN 3
          WHEN 'deployment' THEN 4
          WHEN 'ideas' THEN 5
          WHEN 'bugs' THEN 6
          ELSE 99
        END,
        name ASC
    `
  )

  return rows.map(mapChatChannelRow)
}

export async function listChatMessages(channelId) {
  await assertChatChannel(channelId)

  const { rows } = await pool.query(
    `
      SELECT
        m.id,
        m.channel_id,
        m.author_profile_id,
        m.author_username,
        m.body,
        m.parent_message_id,
        m.is_pinned,
        m.created_at,
        m.updated_at,
        count(r.id)::int AS reply_count,
        max(r.created_at) AS latest_reply_at
      FROM public.platform_chat_messages m
      LEFT JOIN public.platform_chat_messages r
        ON r.parent_message_id = m.id
      WHERE m.channel_id = $1
      GROUP BY m.id
      ORDER BY m.created_at ASC
    `,
    [channelId]
  )

  if (rows.length === 0) {
    return []
  }

  const messageIds = rows.map((row) => row.id)
  const attachmentResult = await pool.query(
    `
      SELECT
        id,
        message_id,
        original_name,
        mime_type,
        file_size,
        created_at
      FROM public.platform_chat_attachments
      WHERE message_id = ANY($1::uuid[])
      ORDER BY created_at ASC
    `,
    [messageIds]
  )
  const attachmentsByMessageId = new Map()

  for (const row of attachmentResult.rows) {
    const attachments = attachmentsByMessageId.get(row.message_id) || []
    attachments.push(mapChatAttachmentRow(row))
    attachmentsByMessageId.set(row.message_id, attachments)
  }

  return rows.map((row) =>
    mapChatMessageRow(row, attachmentsByMessageId.get(row.id) || [])
  )
}

export async function createChatMessage(admin, payload) {
  const channel = await assertChatChannel(payload?.channelId)
  const parentMessageId = trimString(payload?.parentMessageId)
  const authorProfileId = getAdminProfileId(admin)
  const authorUsername = getAdminUsername(admin)
  let parentId = null

  if (!authorProfileId) {
    throw createChatError('CHAT_AUTHOR_INVALID', 'Chat author is invalid', 403)
  }

  if (parentMessageId) {
    parentId = assertUuid(
      parentMessageId,
      'CHAT_PARENT_MESSAGE_INVALID',
      'Thread parent message is invalid'
    )

    const parentResult = await pool.query(
      `
        SELECT id, parent_message_id
        FROM public.platform_chat_messages
        WHERE id = $1
          AND channel_id = $2
        LIMIT 1
      `,
      [parentId, channel.id]
    )
    const parent = parentResult.rows[0]

    if (!parent) {
      throw createChatError(
        'CHAT_PARENT_MESSAGE_NOT_FOUND',
        'Thread parent message not found',
        404
      )
    }

    if (parent.parent_message_id) {
      throw createChatError(
        'CHAT_PARENT_MESSAGE_INVALID',
        'Thread replies can only target top-level messages'
      )
    }
  }

  const { rows } = await pool.query(
    `
      INSERT INTO public.platform_chat_messages (
        channel_id,
        author_profile_id,
        author_username,
        body,
        parent_message_id
      )
      VALUES ($1, $2, $3, $4, $5)
      RETURNING
        id,
        channel_id,
        author_profile_id,
        author_username,
        body,
        parent_message_id,
        is_pinned,
        created_at,
        updated_at,
        0::int AS reply_count,
        NULL::timestamptz AS latest_reply_at
    `,
    [channel.id, authorProfileId, authorUsername, trimString(payload?.body), parentId]
  )

  return mapChatMessageRow(rows[0], [])
}

export async function setChatMessagePinned(messageId, isPinned) {
  const nextMessageId = assertUuid(
    messageId,
    'CHAT_MESSAGE_REQUIRED',
    'Chat message is required'
  )
  const { rows } = await pool.query(
    `
      UPDATE public.platform_chat_messages
      SET is_pinned = $2,
          updated_at = now()
      WHERE id = $1
      RETURNING
        id,
        channel_id,
        author_profile_id,
        author_username,
        body,
        parent_message_id,
        is_pinned,
        created_at,
        updated_at,
        0::int AS reply_count,
        NULL::timestamptz AS latest_reply_at
    `,
    [nextMessageId, isPinned === true]
  )

  if (!rows[0]) {
    throw createChatError('CHAT_MESSAGE_NOT_FOUND', 'Chat message not found', 404)
  }

  return mapChatMessageRow(rows[0], [])
}

export async function storeChatAttachment(messageId, upload) {
  const message = await loadMessageForAttachment(messageId)
  const originalName = sanitizeUploadName(upload?.originalName)
  const mimeType = trimString(upload?.mimeType).toLowerCase().split(';')[0]
  const fileBuffer = Buffer.isBuffer(upload?.buffer) ? upload.buffer : null
  const fileSize = Number(upload?.fileSize) || 0
  const extension = CHAT_UPLOAD_MIME_TYPES.get(mimeType)

  if (!fileBuffer || fileBuffer.length === 0) {
    throw createChatError('CHAT_UPLOAD_REQUIRED', 'Image upload is required')
  }

  if (!extension) {
    throw createChatError(
      'CHAT_UPLOAD_TYPE_UNSUPPORTED',
      'Only png, jpg, webp, and gif images are supported'
    )
  }

  if (fileSize > CHAT_UPLOAD_MAX_BYTES || fileBuffer.length > CHAT_UPLOAD_MAX_BYTES) {
    throw createChatError(
      'CHAT_UPLOAD_TOO_LARGE',
      'Chat images must be 10MB or smaller',
      413
    )
  }

  const filename = `${Date.now()}-${crypto.randomUUID()}.${extension}`
  const storagePath = getRelativeStoragePath(message.id, filename)
  const absolutePath = getAbsoluteStoragePath(storagePath)

  await fs.mkdir(path.dirname(absolutePath), { recursive: true })
  await fs.writeFile(absolutePath, fileBuffer, { flag: 'wx' })

  try {
    const { rows } = await pool.query(
      `
        INSERT INTO public.platform_chat_attachments (
          message_id,
          original_name,
          mime_type,
          file_size,
          storage_path
        )
        VALUES ($1, $2, $3, $4, $5)
        RETURNING
          id,
          message_id,
          original_name,
          mime_type,
          file_size,
          created_at
      `,
      [message.id, originalName, mimeType, fileBuffer.length, storagePath]
    )

    return mapChatAttachmentRow(rows[0])
  } catch (err) {
    await fs.unlink(absolutePath).catch(() => {})
    throw err
  }
}

export async function getChatAttachmentFile(attachmentId) {
  const nextAttachmentId = assertUuid(
    attachmentId,
    'CHAT_ATTACHMENT_REQUIRED',
    'Chat attachment is required'
  )
  const { rows } = await pool.query(
    `
      SELECT
        id,
        message_id,
        original_name,
        mime_type,
        file_size,
        storage_path,
        created_at
      FROM public.platform_chat_attachments
      WHERE id = $1
      LIMIT 1
    `,
    [nextAttachmentId]
  )
  const attachment = rows[0]

  if (!attachment) {
    throw createChatError(
      'CHAT_ATTACHMENT_NOT_FOUND',
      'Chat attachment not found',
      404
    )
  }

  return {
    ...mapChatAttachmentRow(attachment),
    absolutePath: getAbsoluteStoragePath(attachment.storage_path),
  }
}
