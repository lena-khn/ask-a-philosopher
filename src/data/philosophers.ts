// The 10 free philosophers (developer-handoff.md §8). Premium ones are listed for locked states.
export type PhilosopherId =
  | 'socrates' | 'plato' | 'aristotle' | 'alexander' | 'epictetus' | 'marcus-aurelius'
  | 'seneca' | 'nietzsche' | 'ibn-sina' | 'buddha'
  | 'lao-tzu' | 'confucius' | 'diogenes' | 'epicurus' | 'kant' | 'schopenhauer'
  | 'descartes' | 'kierkegaard' | 'al-ghazali' | 'ibn-rushd' | 'machiavelli' | 'musashi' | 'spinoza' | 'locke' | 'camus'
  | 'bacon' | 'napoleon' | 'emerson' | 'jung' | 'wollstonecraft';

export type Philosopher = {
  id: PhilosopherId;
  name: string;
  short: string;
  dates: string;
  tagline: string;
  free: boolean;
  portrait: number;
  /** Schools and topics, used by Library search (e.g. "stoicism"). */
  tags?: string[];
};

export const PHILOSOPHERS: Philosopher[] = [
  { id: 'socrates', name: 'Socrates', short: 'Socrates', dates: 'c. 470–399 BC', tagline: 'Questions everything — starting with you', free: true, portrait: require('@/assets/portraits/socrates.png') },
  { id: 'marcus-aurelius', name: 'Marcus Aurelius', short: 'Marcus', dates: 'AD 121–180', tagline: 'Emperor, Stoic, writing notes to himself', free: true, portrait: require('@/assets/portraits/marcus-aurelius.png') },
  { id: 'nietzsche', name: 'Friedrich Nietzsche', short: 'Nietzsche', dates: '1844–1900', tagline: 'Asks why you really want what you want', free: true, portrait: require('@/assets/portraits/nietzsche.png') },
  { id: 'seneca', name: 'Seneca', short: 'Seneca', dates: 'c. 4 BC–AD 65', tagline: 'On time, anger and living well', free: true, portrait: require('@/assets/portraits/seneca.png') },
  { id: 'epictetus', name: 'Epictetus', short: 'Epictetus', dates: 'c. AD 50–135', tagline: 'What is up to you, and what is not', free: true, portrait: require('@/assets/portraits/epictetus.png') },
  { id: 'plato', name: 'Plato', short: 'Plato', dates: 'c. 428–348 BC', tagline: 'The cave, the soul and the just city', free: true, portrait: require('@/assets/portraits/plato.png') },
  { id: 'aristotle', name: 'Aristotle', short: 'Aristotle', dates: '384–322 BC', tagline: 'Find the middle path, then make it a habit', free: true, portrait: require('@/assets/portraits/aristotle.png') },
  { id: 'alexander', name: 'Alexander the Great', short: 'Alexander', dates: '356–323 BC', tagline: 'Treats your problem like a campaign', free: true, portrait: require('@/assets/portraits/alexander.png') },
  { id: 'buddha', name: 'Gautama Buddha', short: 'Buddha', dates: 'c. 5th century BC', tagline: 'Look at the craving beneath the problem', free: true, portrait: require('@/assets/portraits/buddha.png') },
  { id: 'ibn-sina', name: 'Ibn Sina', short: 'Ibn Sina', dates: '980–1037', tagline: 'Define the terms, then reason step by step', free: true, portrait: require('@/assets/portraits/ibn-sina.png') },
  { id: 'lao-tzu', name: 'Lao Tzu', short: 'Lao Tzu', dates: '6th century BC (traditional)', tagline: 'Few words, and water that wins', free: false, portrait: require('@/assets/portraits/lao-tzu.png') },
  { id: 'confucius', name: 'Confucius', short: 'Confucius', dates: '551–479 BC', tagline: 'Character, ritual and good relationships', free: false, portrait: require('@/assets/portraits/confucius.png') },
  { id: 'diogenes', name: 'Diogenes', short: 'Diogenes', dates: 'c. 412–323 BC', tagline: 'Laughs at everything you think you need', free: false, portrait: require('@/assets/portraits/diogenes.png') },
  { id: 'epicurus', name: 'Epicurus', short: 'Epicurus', dates: '341–270 BC', tagline: 'Simple pleasures, good friends, no fear', free: false, portrait: require('@/assets/portraits/epicurus.png') },
  { id: 'kant', name: 'Immanuel Kant', short: 'Kant', dates: '1724–1804', tagline: 'Would it be right if everyone did it?', free: false, portrait: require('@/assets/portraits/kant.png') },
  { id: 'schopenhauer', name: 'Arthur Schopenhauer', short: 'Schopenhauer', dates: '1788–1860', tagline: 'Honest about suffering, fond of art', free: false, portrait: require('@/assets/portraits/schopenhauer.png') },
  { id: 'descartes', name: 'René Descartes', short: 'Descartes', dates: '1596–1650', tagline: 'Doubt everything, then rebuild', free: false, portrait: require('@/assets/portraits/descartes.png') },
  { id: 'kierkegaard', name: 'Søren Kierkegaard', short: 'Kierkegaard', dates: '1813–1855', tagline: 'Faith, anxiety and becoming yourself', free: false, portrait: require('@/assets/portraits/kierkegaard.png') },
  { id: 'al-ghazali', name: 'Al-Ghazali', short: 'Al-Ghazali', dates: '1058–1111', tagline: 'The limits of reason and the search for certainty', free: false, portrait: require('@/assets/portraits/al-ghazali.png') },
  { id: 'ibn-rushd', name: 'Ibn Rushd', short: 'Ibn Rushd', dates: '1126–1198', tagline: 'Reason and faith in harmony', free: false, portrait: require('@/assets/portraits/ibn-rushd.png') },
  { id: 'machiavelli', name: 'Niccolò Machiavelli', short: 'Machiavelli', dates: '1469–1527', tagline: 'Power as it is, not as it should be', free: false, portrait: require('@/assets/portraits/machiavelli.png') },
  { id: 'musashi', name: 'Miyamoto Musashi', short: 'Musashi', dates: 'c. 1584–1645', tagline: 'Strategy, discipline and the way of the sword', free: false, portrait: require('@/assets/portraits/musashi.png') },
  { id: 'spinoza', name: 'Baruch Spinoza', short: 'Spinoza', dates: '1632–1677', tagline: 'Freedom through understanding', free: false, portrait: require('@/assets/portraits/spinoza.png') },
  { id: 'locke', name: 'John Locke', short: 'Locke', dates: '1632–1704', tagline: 'Experience, rights and tolerance', free: false, portrait: require('@/assets/portraits/locke.png') },
  { id: 'camus', name: 'Albert Camus', short: 'Camus', dates: '1913–1960', tagline: 'Living fully in an absurd world', free: false, portrait: require('@/assets/portraits/camus.png') },
  { id: 'bacon', name: 'Francis Bacon', short: 'Bacon', dates: '1561–1626', tagline: 'Test it before you believe it', free: false, portrait: require('@/assets/portraits/bacon.png') },
  { id: 'napoleon', name: 'Napoleon Bonaparte', short: 'Napoleon', dates: '1769–1821', tagline: 'Decide fast, and know your ground', free: false, portrait: require('@/assets/portraits/napoleon.png') },
  { id: 'emerson', name: 'Ralph Waldo Emerson', short: 'Emerson', dates: '1803–1882', tagline: 'Trust yourself', free: false, portrait: require('@/assets/portraits/emerson.png') },
  { id: 'jung', name: 'Carl Jung', short: 'Jung', dates: '1875–1961', tagline: 'Meet the parts of you that you hide', free: false, portrait: require('@/assets/portraits/jung.png') },
  { id: 'wollstonecraft', name: 'Mary Wollstonecraft', short: 'Wollstonecraft', dates: '1759–1797', tagline: 'Reason belongs to women too', free: false, portrait: require('@/assets/portraits/wollstonecraft.png') },
];

/** Schools and topics for search. */
const TAGS: Record<string, string[]> = {
  socrates: ['socratic method', 'ethics', 'ancient greek', 'virtue'],
  plato: ['platonism', 'forms', 'politics', 'justice', 'ancient greek', 'dialogues'],
  aristotle: ['aristotelian', 'ethics', 'virtue', 'politics', 'logic', 'ancient greek'],
  alexander: ['leadership', 'history', 'ancient greek', 'strategy'],
  epictetus: ['stoicism', 'stoic', 'ethics', 'roman'],
  'marcus-aurelius': ['stoicism', 'stoic', 'ethics', 'roman', 'meditation'],
  seneca: ['stoicism', 'stoic', 'ethics', 'roman', 'letters'],
  nietzsche: ['existentialism', 'nihilism', 'morality', 'german', 'will to power'],
  buddha: ['buddhism', 'mindfulness', 'meditation', 'eastern', 'suffering'],
  'ibn-sina': ['islamic philosophy', 'medicine', 'soul', 'metaphysics'],
  'lao-tzu': ['taoism', 'daoism', 'tao', 'eastern', 'chinese'],
  confucius: ['confucianism', 'ethics', 'eastern', 'chinese', 'virtue'],
  diogenes: ['cynicism', 'cynic', 'ancient greek'],
  epicurus: ['epicureanism', 'pleasure', 'happiness', 'ancient greek'],
  kant: ['ethics', 'reason', 'enlightenment', 'german', 'metaphysics', 'idealism'],
  schopenhauer: ['pessimism', 'will', 'german', 'suffering'],
  descartes: ['rationalism', 'doubt', 'mind', 'french', 'method'],
  kierkegaard: ['existentialism', 'faith', 'anxiety', 'danish'],
  'al-ghazali': ['islamic philosophy', 'sufism', 'faith', 'certainty'],
  'ibn-rushd': ['islamic philosophy', 'aristotelian', 'reason', 'faith'],
  machiavelli: ['politics', 'power', 'renaissance', 'italian'],
  musashi: ['strategy', 'martial arts', 'japanese', 'discipline'],
  spinoza: ['rationalism', 'ethics', 'god', 'freedom'],
  locke: ['empiricism', 'politics', 'liberty', 'rights', 'enlightenment'],
  camus: ['existentialism', 'absurdism', 'absurd', 'french'],
  bacon: ['empiricism', 'science', 'method', 'essays', 'renaissance'],
  napoleon: ['leadership', 'strategy', 'history', 'power', 'french'],
  emerson: ['transcendentalism', 'self-reliance', 'nature', 'american', 'essays'],
  jung: ['psychology', 'unconscious', 'dreams', 'shadow', 'archetypes'],
  wollstonecraft: ['feminism', 'education', 'rights', 'enlightenment'],
};
for (const p of PHILOSOPHERS) p.tags = TAGS[p.id] ?? [];

/** Short school / tradition label shown under each philosopher. */
export const SCHOOL: Record<string, string> = {
  socrates: 'Classical Greek', plato: 'Platonism', aristotle: 'Aristotelianism', alexander: 'Leadership',
  epictetus: 'Stoicism', 'marcus-aurelius': 'Stoicism', seneca: 'Stoicism', nietzsche: 'Existentialism',
  buddha: 'Buddhism', 'ibn-sina': 'Islamic philosophy', 'lao-tzu': 'Taoism', confucius: 'Confucianism',
  diogenes: 'Cynicism', epicurus: 'Epicureanism', kant: 'Enlightenment', schopenhauer: 'Pessimism',
  descartes: 'Rationalism', kierkegaard: 'Existentialism', 'al-ghazali': 'Islamic philosophy', 'ibn-rushd': 'Islamic philosophy',
  machiavelli: 'Political philosophy', musashi: 'Way of strategy', spinoza: 'Rationalism', locke: 'Empiricism', camus: 'Absurdism',
  bacon: 'Empiricism', napoleon: 'Leadership', emerson: 'Transcendentalism', jung: 'Psychology', wollstonecraft: 'Enlightenment',
};

export const byId = (id: string) => PHILOSOPHERS.find((p) => p.id === id);
