import fs from 'node:fs/promises'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import {ESLint} from 'eslint'
import globals from 'globals'
import hooks from 'eslint-plugin-react-hooks'
const tracked=execFileSync('git',['ls-files','--cached','--others','--exclude-standard'],{encoding:'utf8'}).trim().split('\n')
const code=tracked.filter(f=>/\.(jsx?|tsx?|css|sql)$/.test(f)&&!f.startsWith('docs/')&&!f.startsWith('qa/'))
const contents=await Promise.all(code.map(async file=>({file,text:await fs.readFile(file,'utf8')})))
const importProblems=[]
for(const {file,text} of contents.filter(x=>/\.[jt]sx?$/.test(x.file))){
  for(const m of text.matchAll(/(?:from\s*|import\s*|new URL\(\s*)['"](\.[^'"]+)['"]/g)){
    const target=path.posix.normalize(path.posix.join(path.posix.dirname(file),m[1]))
    const variants=[target,...['.js','.jsx','.ts','.tsx','/index.js','/index.jsx'].map(ext=>target+ext)]
    if(!variants.some(v=>tracked.includes(v))){
      const wrongCase=tracked.find(t=>variants.some(v=>v.toLowerCase()===t.toLowerCase()))
      importProblems.push({file,line:text.slice(0,m.index).split('\n').length,specifier:m[1],actual:wrongCase||null})
    }
  }
}
const eslint=new ESLint({overrideConfigFile:true,overrideConfig:[{files:['**/*.{js,jsx,ts,tsx}'],languageOptions:{ecmaVersion:'latest',sourceType:'module',parserOptions:{ecmaFeatures:{jsx:true}},globals:{...globals.browser,...globals.node}},plugins:{'react-hooks':hooks},rules:{'no-undef':'error','no-unreachable':'error','no-dupe-keys':'error','no-constant-condition':'error','react-hooks/rules-of-hooks':'error','react-hooks/exhaustive-deps':'warn'}}]})
const lint=await eslint.lintFiles(['src/**/*.{js,jsx}','platform-api/**/*.js'])
const report={commit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),inventory:contents.map(x=>({file:x.file,lines:x.text.split('\n').length})),importProblems,lint:lint.filter(x=>x.messages.length).map(x=>({file:path.relative(process.cwd(),x.filePath),messages:x.messages}))}
await fs.writeFile(path.join(process.env.QA_OUT || 'qa','static-results.json'),JSON.stringify(report,null,2))
console.log(JSON.stringify({files:contents.length,lines:report.inventory.reduce((n,x)=>n+x.lines,0),importProblems,lint:report.lint},null,2))
