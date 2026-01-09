// will get from DB later

const NEWS = [
  {
    id: 1,
    title: 'Ny exklusiv Springbank – 10yo single-cask',
    date: '2025-01-05',
    excerpt: 'Vi har fått in en limiterad 10-åring från Springbank. Endast ett fåtal cl per kväll.',
    content:
      'En sällsynt fatprovning från Springbank har anlänt till baren — 10 års mognad och single-cask-buteljering. Begränsat antal flaskor; vi serverar små smakprov under kvällarna. Kontakta oss för bokning och förköp.',
  },
  {
    id: 2,
    title: 'Whiskeyprovning: Islay-special',
    date: '2025-01-01',
    excerpt: 'Anmäl dig till vår Islay-kväll där vi provar fem rökiga favoriter.',
    content:
      'Vår Islay-kväll fokuserar på torviga och rökiga expressioner — från lätt rök till fet fenol. Perfekt för den som vill fördjupa sig i rökighetens nyanser.',
  },
  {
    id: 3,
    title: 'Menyuppdatering — vårens cocktails',
    date: '2024-12-15',
    excerpt: 'Ny cocktailmeny med säsongsingredienser och whiskeybaserade signaturdrinkar.',
    content:
      'Våra bartendrar har tagit fram en vårmeny med lokala råvaror och whiskey som bas. Två nya signaturcocktails lanseras under provningskvällarna.',
  },
  // {
  //   id: 4,
  //   title: 'Samarbete med lokal importör',
  //   date: '2024-11-28',
  //   excerpt: 'Vi jobbar nu med Symposion AB för att ta in fler småskaliga buteljeringar.',
  //   content:
  //     'Genom samarbetet med Symposion AB kan vi erbjuda unika buteljeringar och få tillgång till sällsynta fat. Håll utkik i baren för exklusiva släpp.',
  // },
  // {
  //   id: 5,
  //   title: 'Lunch-Whiskey: korta provningar under dagtid',
  //   date: '2024-10-20',
  //   excerpt: 'Ny format: prova tre glas under en timme mellan 12–14, perfekt för nyfikna kollegor.',
  //   content:
  //     'Lunch-Whiskey är ett komprimerat smakformat — tre noga utvalda glas under en timme. Ett bra sätt att introducera kollegor eller vänner utan att boka kvällstid.',
  // },
  // {
  //   id: 6,
  //   title: "Buteljare Cadenhead's exklusiva släpp",
  //   date: '2024-09-30',
  //   excerpt: "Cadenhead's har valt ut en unik fatserie — kommer till baren nästa vecka.",
  //   content:
  //     "Cadenhead's har levererat ett litet parti av single-cask-buteljeringar. Vi planerar en lanseringskväll med presentation från vår importör.",
  // },
  // {
  //   id: 7,
  //   title: 'Ny tappning från GlenDruid – Peated Finish',
  //   date: '2024-09-10',
  //   excerpt: 'En experimentell tappning med lätt rökighet och sherryfinish.',
  //   content: 'GlenDruid har arbetat med en ny finish som balanserar sherrytoner och mild rökighet — perfekt för prova-på kvällar.',
  // },
  // {
  //   id: 8,
  //   title: 'Kockkväll: Mat & Whiskey-pairing',
  //   date: '2024-08-28',
  //   excerpt: 'Vår köksmästare har tagit fram en fyra-rätters meny med whiskeyparningar.',
  //   content: 'En särskild kväll där varje rätt paras med en noggrant utvald whiskey. Begränsat antal platser.',
  // },
  // {
  //   id: 9,
  //   title: 'Cocktailkurs för nybörjare',
  //   date: '2024-08-05',
  //   excerpt: 'Lär dig grunderna i att blanda klassiska whiskeycocktails.',
  //   content: 'Kort kurs där du får prova och blanda tre klassiska cocktails under handledning av vår bartender.',
  // },
  // {
  //   id: 10,
  //   title: 'Barrelsøk: säsongens fatval',
  //   date: '2024-07-18',
  //   excerpt: 'Vi öppnar ett särskilt fat för att smaka säsongens karaktär.',
  //   content: 'Fatet visar säsongens toner och ger en unik insikt i lagringspåverkan.',
  // },
  // {
  //   id: 11,
  //   title: 'Ny importörsserie – nordiska buteljeringar',
  //   date: '2024-06-30',
  //   excerpt: 'Smaka nordiska fatval och lokalt samarbete.',
  //   content: 'En serie buteljeringar som utforskar nordiska smaker och fatval.',
  // },
  // {
  //   id: 12,
  //   title: 'Sommarmeny lanserad',
  //   date: '2024-06-05',
  //   excerpt: 'Lättare rätter och somriga cocktails på menyn.',
  //   content: 'Menyn kombinerar säsongens råvaror med våra favoriter från whiskyhyllan.',
  // },
  // {
  //   id: 13,
  //   title: 'Whiskey & Ost – provning',
  //   date: '2024-05-20',
  //   excerpt: 'Upptäck hur ost förändrar whiskeyns uttryck.',
  //   content: 'En experimentell provning med fyra whiskey och fyra ostar — boka i förväg.',
  // },
  // {
  //   id: 14,
  //   title: 'Barens öppettider under helgdagar',
  //   date: '2024-05-01',
  //   excerpt: 'Se våra ändrade öppettider under högtid.',
  //   content: 'Vi har specialöppettider för Kristi himmelfärd och nationaldagarna.',
  // },
  // {
  //   id: 15,
  //   title: 'Gästbryggare kväll',
  //   date: '2024-04-12',
  //   excerpt: 'Vi bjuder in en lokal bryggare som presenterar nya fatlagringar.',
  //   content: 'En kväll dedikerad till samarbeten och små batcher — begränsade platser.',
  // },
]

export default NEWS
