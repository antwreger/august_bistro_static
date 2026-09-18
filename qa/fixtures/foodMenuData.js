// Format for backend tenant_content table
const FOOD_MENU_CONTENT = {
  key: 'food_menu',
  value: JSON.stringify([
    {
      title: 'Mindre',
      items: [
        { name: 'Oliver', price: '55kr' },
        {
          name: 'Vitlöksbröd',
          price: '75kr',
          ingredients: 'vitlöksbröd - aioli',
        },
        {
          name: 'Rökta Räkor',
          price: '125kr',
          ingredients: 'citron & dillmajjo - surdegsbröd',
        },
        {
          name: 'Spicy Skagen',
          price: '155kr',
          ingredients:
            'räkor - majjo - dill - rödlök - sriracha - ingefära - koriander - surdegsbröd',
        },
        {
          name: 'Friterad Bläckfisk',
          price: '145kr',
          ingredients: 'aioli - citron',
        },
      ],
    },
    {
      title: 'Mellan',
      items: [
        {
          name: 'Girasolepasta fylld med Burrata',
          price: '169kr',
          ingredients:
            'semitorkad tomat - kronärtskocka - persiljedressing - parmesan',
        },
        {
          name: 'Råbiff',
          price: '175kr',
          ingredients:
            'picklad rödbeta - kapris - cornichons - parmesan - dijonnaise',
          addons: ['Tillägg: parmesanslungad pommes 55kr chili - dipp'],
        },
        {
          name: 'Karaage',
          price: '165kr',
          ingredients:
            'japansk friterad kyckling - gurk & koriandersallad - chili & ponzudipp',
        },
        {
          name: 'Fried Smoked Fishcakes',
          price: '159kr',
          ingredients: 'citron & dillmajjo',
        },
      ],
    },
    {
      title: 'Större',
      items: [
        {
          name: 'Portergryta',
          price: '249kr',
          ingredients: 'biff - skogssvamp - potatismos',
        },
        {
          name: 'Köttbullar på Kalv & Älgfärs',
          price: '195kr',
          ingredients: 'gräddsås - lingon - picklad gurka - friterad potatis',
        },
        {
          name: 'Krämig Fiskgryta',
          price: '249kr',
          ingredients: 'torsk/lax/räkor - potatis',
        },
        {
          name: 'Ugnsbakad Torskrygg',
          price: '269kr',
          ingredients: 'räkor - vitvinssås - potatispuré - babyspenat',
        },
      ],
    },
    {
      title: 'Sött',
      items: [
        { name: 'Chokladtryffel', price: '39kr' },
        {
          name: 'Salt Caramel Brownie',
          price: '109kr',
          ingredients: 'nötter - gräddig nötglass - chokladsås - grädde',
        },
        { name: 'Crème Brûlée (begränsat antal)', price: '119kr' },
      ],
    },
  ]),
  updated_at: '2024-01-01T00:00:00Z',
}

export default FOOD_MENU_CONTENT
