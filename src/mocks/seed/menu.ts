import type {
  Allergen,
  DietaryTag,
  ItemSize,
  MenuCategory,
  MenuImage,
  MenuItem,
  ModifierGroup,
  ModifierOption,
  Offer,
  TimeWindow,
} from '@/features/customer-menu/schemas/menu.schema'
import { MENU_IMAGE_SOURCES } from './menu-images'

/* ─── Helpers ───────────────────────────────────────────────────────────── */

/** Delivery prices are ~10% higher (packaging + aggregator costs), rounded up to whole dirhams. */
const dp = (price: number) => Math.ceil(price * 1.1)

const opt = (
  id: string,
  nameEn: string,
  nameAr: string,
  price = 0,
  calories = 0,
  isAvailable = true,
): ModifierOption => ({ id, nameEn, nameAr, price, calories, isAvailable })

const group = (
  id: string,
  nameEn: string,
  nameAr: string,
  min: number,
  max: number,
  options: ModifierOption[],
): ModifierGroup => ({ id, nameEn, nameAr, min, max, options })

const size = (id: string, nameEn: string, nameAr: string, price: number, calories: number) =>
  ({ id, nameEn, nameAr, price, deliveryPrice: dp(price), calories }) satisfies ItemSize

/** Served from /public/media/menu (not /menu, which is the storefront route). */
const IMG = `${import.meta.env.BASE_URL}media/menu`

export function menuImages(key: string): MenuImage[] {
  const source = MENU_IMAGE_SOURCES[key]
  if (!source) return []
  const main: MenuImage = {
    src: `${IMG}/${key}-800.webp`,
    srcSet: `${IMG}/${key}-400.webp 400w, ${IMG}/${key}-800.webp 800w`,
    blurDataUrl: source.blur,
  }
  if (!source.closeup || !source.closeupBlur) return [main]
  return [
    main,
    {
      src: `${IMG}/${key}-closeup-800.webp`,
      srcSet: `${IMG}/${key}-closeup-800.webp 800w`,
      blurDataUrl: source.closeupBlur,
    },
  ]
}

export const coverImage = (): MenuImage => ({
  src: `${IMG}/cover-1600.webp`,
  srcSet: `${IMG}/cover-800.webp 800w, ${IMG}/cover-1600.webp 1600w`,
  blurDataUrl: MENU_IMAGE_SOURCES.cover?.blur ?? '',
})

/* ─── Shared modifier groups ────────────────────────────────────────────── */

const G = {
  bread: group('bread', 'Choose your bread', 'اختر الخبز', 1, 1, [
    opt('brioche', 'Brioche bun', 'خبز بريوش'),
    opt('potato', 'Potato bun', 'خبز البطاطس'),
    opt('gluten-free', 'Gluten-free bun', 'خبز خالٍ من الغلوتين', 4, -30),
    opt('lettuce', 'Lettuce wrap (low carb)', 'لفّ بالخس (قليل الكربوهيدرات)', 0, -180),
  ]),
  burgerExtras: group('extras', 'Extra toppings', 'إضافات', 0, 5, [
    opt('cheddar', 'Extra cheddar', 'شيدر إضافي', 4, 110),
    opt('beef-bacon', 'Beef bacon', 'لحم مقدد بقري', 6, 120),
    opt('egg', 'Fried egg', 'بيضة مقلية', 4, 90),
    opt('onions', 'Caramelised onions', 'بصل مكرمل', 3, 60),
    opt('jalapenos', 'Jalapeños', 'هالبينو', 2, 5),
    opt('avocado', 'Avocado', 'أفوكادو', 6, 80, false),
  ]),
  doneness: group('doneness', 'How would you like it cooked?', 'درجة الاستواء', 1, 1, [
    opt('rare', 'Rare', 'نيء قليلاً'),
    opt('medium-rare', 'Medium rare', 'متوسط النضج إلى نيء'),
    opt('medium', 'Medium', 'متوسط النضج'),
    opt('medium-well', 'Medium well', 'متوسط إلى جيد النضج'),
    opt('well-done', 'Well done', 'مطهو جيداً'),
  ]),
  steakSauce: group('sauce', 'Choose a sauce', 'اختر الصلصة', 1, 1, [
    opt('peppercorn', 'Peppercorn', 'الفلفل الأسود'),
    opt('mushroom', 'Mushroom', 'الفطر'),
    opt('chimichurri', 'Chimichurri', 'تشيميتشوري'),
    opt('bearnaise', 'Béarnaise', 'بيرنيز'),
  ]),
  side: group('side', 'Choose a side', 'اختر طبقاً جانبياً', 1, 1, [
    opt('fries', 'Skinny fries', 'بطاطس رفيعة', 0, 320),
    opt('sweet-potato', 'Sweet potato fries', 'بطاطا حلوة مقلية', 4, 340),
    opt('mash', 'Creamy mash', 'بطاطس مهروسة كريمية', 0, 280),
    opt('salad', 'Garden salad', 'سلطة خضراء', 0, 90),
    opt('veg', 'Grilled vegetables', 'خضار مشوية', 3, 120),
  ]),
  saladProtein: group('protein', 'Add protein', 'أضف بروتين', 0, 1, [
    opt('chicken', 'Grilled chicken', 'دجاج مشوي', 12, 190),
    opt('shrimp', 'Grilled shrimp', 'روبيان مشوي', 18, 140),
    opt('halloumi', 'Grilled halloumi', 'حلوم مشوي', 10, 220),
    opt('salmon', 'Salmon', 'سلمون', 22, 230),
  ]),
  dressing: group('dressing', 'Dressing', 'الصلصة', 1, 1, [
    opt('vinaigrette', 'House vinaigrette', 'صلصة الخل الخاصة', 0, 90),
    opt('lemon-tahini', 'Lemon tahini', 'طحينة بالليمون', 0, 110),
    opt('balsamic', 'Balsamic', 'بلسميك', 0, 70),
    opt('on-side', 'On the side', 'على الجانب', 0, 0),
  ]),
  pasta: group('pasta', 'Pasta', 'نوع الباستا', 1, 1, [
    opt('penne', 'Penne', 'بيني'),
    opt('spaghetti', 'Spaghetti', 'سباغيتي'),
    opt('gf-penne', 'Gluten-free penne', 'بيني خالٍ من الغلوتين', 5),
  ]),
  pastaExtras: group('extras', 'Extras', 'إضافات', 0, 3, [
    opt('parmesan', 'Extra parmesan', 'بارميزان إضافي', 3, 80),
    opt('chicken', 'Grilled chicken', 'دجاج مشوي', 12, 190),
    opt('mushrooms', 'Mushrooms', 'فطر', 4, 30),
    opt('chili', 'Chili flakes', 'رقائق الفلفل الحار', 0, 0),
  ]),
  crust: group('crust', 'Crust', 'نوع العجينة', 1, 1, [
    opt('classic', 'Classic', 'كلاسيكية'),
    opt('thin', 'Thin & crispy', 'رقيقة ومقرمشة', 0, -80),
    opt('gluten-free', 'Gluten-free', 'خالية من الغلوتين', 6, -40),
  ]),
  pizzaToppings: group('toppings', 'Extra toppings', 'إضافات', 0, 5, [
    opt('mozzarella', 'Extra mozzarella', 'موزاريلا إضافية', 5, 160),
    opt('olives', 'Olives', 'زيتون', 3, 40),
    opt('mushrooms', 'Mushrooms', 'فطر', 4, 20),
    opt('jalapenos', 'Jalapeños', 'هالبينو', 3, 5),
    opt('chicken', 'Grilled chicken', 'دجاج مشوي', 8, 150),
  ]),
  spice: group('spice', 'Spice level', 'درجة الحرارة', 1, 1, [
    opt('mild', 'Mild', 'خفيف'),
    opt('medium', 'Medium', 'متوسط'),
    opt('hot', 'Hot 🔥', 'حار 🔥'),
  ]),
  wingSauce: group('sauce', 'Choose a sauce', 'اختر الصلصة', 1, 1, [
    opt('buffalo', 'Buffalo', 'بافلو'),
    opt('honey-garlic', 'Honey garlic', 'العسل والثوم'),
    opt('bbq', 'Smoky BBQ', 'باربكيو مدخن'),
    opt('gochujang', 'Korean gochujang', 'غوتشوجانغ الكوري'),
  ]),
  dip: group('dip', 'Choose a dip', 'اختر الصلصة', 1, 1, [
    opt('honey-mustard', 'Honey mustard', 'العسل والخردل'),
    opt('garlic-mayo', 'Garlic mayo', 'مايونيز بالثوم'),
    opt('bbq', 'BBQ', 'باربكيو'),
    opt('sweet-chili', 'Sweet chili', 'الفلفل الحلو'),
  ]),
  dips: group('dips', 'Add dips', 'أضف صلصات', 0, 3, [
    opt('toum', 'Garlic toum', 'ثومية', 2, 90),
    opt('hummus', 'Hummus', 'حمص', 5, 120),
    opt('tahini', 'Tahini', 'طحينة', 2, 90),
    opt('chili', 'Chili sauce', 'صلصة حارة', 2, 15),
  ]),
  eggs: group('eggs', 'Eggs your way', 'البيض على طريقتك', 1, 1, [
    opt('sunny', 'Sunny side up', 'عيون'),
    opt('scrambled', 'Scrambled', 'مخفوق'),
    opt('poached', 'Poached', 'مسلوق بدون قشر'),
    opt('egg-white', 'Egg-white omelette', 'أومليت بياض البيض', 3, -60),
  ]),
  breakfastExtras: group('extras', 'Add extras', 'إضافات', 0, 4, [
    opt('avocado', 'Avocado', 'أفوكادو', 7, 120),
    opt('halloumi', 'Grilled halloumi', 'حلوم مشوي', 8, 220),
    opt('beef-bacon', 'Beef bacon', 'لحم مقدد بقري', 8, 140),
    opt('mushrooms', 'Sautéed mushrooms', 'فطر سوتيه', 5, 40),
    opt('egg', 'Extra egg', 'بيضة إضافية', 4, 90),
  ]),
  pancakeTopping: group('topping', 'Choose a topping', 'اختر الإضافة', 1, 1, [
    opt('maple', 'Maple syrup', 'شراب القيقب', 0, 110),
    opt('nutella', 'Nutella', 'نوتيلا', 4, 200),
    opt('berries', 'Berries & cream', 'توت وكريمة', 5, 150),
    opt('lotus', 'Lotus biscoff', 'لوتس بسكوف', 5, 210),
  ]),
  iceCream: group('scoop', 'Add a scoop', 'أضف كرة آيس كريم', 0, 2, [
    opt('vanilla', 'Vanilla', 'فانيليا', 6, 140),
    opt('pistachio', 'Pistachio', 'فستق', 7, 150),
    opt('salted-caramel', 'Salted caramel', 'كراميل مملح', 7, 160),
  ]),
  milk: group('milk', 'Milk', 'الحليب', 1, 1, [
    opt('full', 'Full cream', 'كامل الدسم'),
    opt('skimmed', 'Skimmed', 'خالي الدسم', 0, -40),
    opt('oat', 'Oat', 'الشوفان', 3, 10),
    opt('almond', 'Almond', 'اللوز', 3, -30),
  ]),
  coffeeExtras: group('extras', 'Extras', 'إضافات', 0, 3, [
    opt('shot', 'Extra shot', 'جرعة إسبريسو إضافية', 4, 5),
    opt('vanilla', 'Vanilla syrup', 'شراب الفانيليا', 3, 60),
    opt('caramel', 'Caramel syrup', 'شراب الكراميل', 3, 60),
    opt('hazelnut', 'Hazelnut syrup', 'شراب البندق', 3, 60),
  ]),
  sweetness: group('sweetness', 'Sweetness', 'درجة الحلاوة', 1, 1, [
    opt('none', 'No sugar', 'بدون سكر', 0, -60),
    opt('less', 'Less sweet', 'سكر خفيف', 0, -30),
    opt('regular', 'Regular', 'عادي'),
  ]),
  smoothieFlavour: group('flavour', 'Flavour', 'النكهة', 1, 1, [
    opt('mango-passion', 'Mango passion', 'مانجو وباشن فروت'),
    opt('berry', 'Berry blast', 'مزيج التوت'),
    opt('green', 'Green detox', 'الديتوكس الأخضر'),
    opt('strawberry-banana', 'Strawberry banana', 'فراولة وموز'),
  ]),
  mojitoFlavour: group('flavour', 'Flavour', 'النكهة', 1, 1, [
    opt('classic', 'Classic', 'كلاسيكي'),
    opt('passion-fruit', 'Passion fruit', 'باشن فروت', 3, 30),
    opt('strawberry', 'Strawberry', 'فراولة', 3, 30),
  ]),
  comboSide: group('combo-side', 'Choose your side', 'اختر الطبق الجانبي', 1, 1, [
    opt('fries', 'Fries', 'بطاطس مقلية', 0, 320),
    opt('truffle-fries', 'Truffle parmesan fries', 'بطاطس بالترافل', 6, 380),
    opt('salad', 'Side salad', 'سلطة جانبية', 0, 90),
  ]),
  comboDrink: group('combo-drink', 'Choose your drink', 'اختر المشروب', 1, 1, [
    opt('lemon-tea', 'Iced lemon tea', 'شاي مثلج بالليمون', 0, 90),
    opt('mojito', 'Virgin mojito', 'موهيتو', 4, 120),
    opt('soft-drink', 'Soft drink', 'مشروب غازي', 0, 140),
    opt('water', 'Still water', 'مياه', 0, 0),
  ]),
}

/* ─── Categories ────────────────────────────────────────────────────────── */

const BREAKFAST: TimeWindow = { from: '07:00', to: '11:30' }

export const MENU_CATEGORIES: MenuCategory[] = [
  { id: 'breakfast', nameEn: 'Breakfast', nameAr: 'الفطور', availability: BREAKFAST },
  { id: 'starters', nameEn: 'Starters', nameAr: 'المقبلات', availability: null },
  { id: 'salads', nameEn: 'Salads & Bowls', nameAr: 'السلطات', availability: null },
  { id: 'grills', nameEn: 'Grills', nameAr: 'المشويات', availability: null },
  { id: 'burgers', nameEn: 'Burgers & Wraps', nameAr: 'البرجر واللفائف', availability: null },
  { id: 'pasta', nameEn: 'Pasta & Pizza', nameAr: 'الباستا والبيتزا', availability: null },
  { id: 'desserts', nameEn: 'Desserts', nameAr: 'الحلويات', availability: null },
  { id: 'drinks', nameEn: 'Drinks', nameAr: 'المشروبات', availability: null },
]

/* ─── Items ─────────────────────────────────────────────────────────────── */

interface Def {
  id: string
  cat: string
  en: string
  ar: string
  dEn: string
  dAr: string
  price: number
  kcal: number
  allergens?: Allergen[]
  tags?: DietaryTag[]
  prep: number
  sizes?: ItemSize[]
  groups?: ModifierGroup[]
  soldOut?: boolean
  window?: TimeWindow
  popularity: number
  ageDays: number
  combo?: boolean
}

// prettier-ignore
const DEFS: Def[] = [
  // Breakfast (07:00–11:30)
  { id: 'avocado-egg-toast', cat: 'breakfast', en: 'Avocado & Egg Toast', ar: 'توست الأفوكادو والبيض', dEn: 'Smashed avocado on toasted sourdough with an egg your way, chili flakes and micro herbs.', dAr: 'أفوكادو مهروس على خبز العجين المخمّر المحمّص مع بيضة على طريقتك ورقائق الفلفل الحار وأعشاب صغيرة.', price: 42, kcal: 520, allergens: ['gluten', 'eggs'], tags: ['vegetarian', 'bestSeller'], prep: 12, groups: [G.eggs, G.breakfastExtras], window: BREAKFAST, popularity: 410, ageDays: 210 },
  { id: 'sunny-breakfast-plate', cat: 'breakfast', en: 'Sunny Breakfast Plate', ar: 'طبق الفطور المشمس', dEn: 'Two eggs your way, grilled tomato, sautéed mushrooms, beef bacon and buttered toast.', dAr: 'بيضتان على طريقتك مع طماطم مشوية وفطر سوتيه ولحم مقدد بقري وخبز محمّص بالزبدة.', price: 52, kcal: 760, allergens: ['gluten', 'eggs', 'dairy'], prep: 15, groups: [G.eggs, G.breakfastExtras], window: BREAKFAST, popularity: 260, ageDays: 300 },
  { id: 'brioche-french-toast', cat: 'breakfast', en: 'Brioche French Toast', ar: 'توست فرنسي بالبريوش', dEn: 'Thick-cut brioche, caramelised banana, fresh berries and maple syrup.', dAr: 'بريوش سميك مع موز مكرمل وتوت طازج وشراب القيقب.', price: 46, kcal: 680, allergens: ['gluten', 'dairy', 'eggs'], tags: ['vegetarian', 'chefsPick'], prep: 12, groups: [G.iceCream], window: BREAKFAST, popularity: 220, ageDays: 260 },
  { id: 'buttermilk-pancakes', cat: 'breakfast', en: 'Buttermilk Pancake Stack', ar: 'فطائر البانكيك باللبن', dEn: 'Fluffy buttermilk pancakes, whipped butter and your favourite topping.', dAr: 'فطائر بانكيك هشة باللبن مع زبدة مخفوقة والإضافة المفضلة لديك.', price: 39, kcal: 640, allergens: ['gluten', 'dairy', 'eggs'], tags: ['vegetarian'], prep: 12, sizes: [size('short', 'Short stack (3)', 'ثلاث قطع', 39, 640), size('tall', 'Tall stack (5)', 'خمس قطع', 49, 980)], groups: [G.pancakeTopping], window: BREAKFAST, popularity: 300, ageDays: 280 },
  { id: 'berry-yogurt-parfait', cat: 'breakfast', en: 'Berry Yogurt Parfait', ar: 'بارفيه الزبادي بالتوت', dEn: 'Greek yogurt layered with house granola, strawberries and wild honey.', dAr: 'زبادي يوناني بطبقات من الجرانولا المنزلية والفراولة والعسل البري.', price: 32, kcal: 380, allergens: ['dairy', 'nuts', 'gluten'], tags: ['vegetarian', 'new'], prep: 5, window: BREAKFAST, popularity: 90, ageDays: 6 },

  // Starters
  { id: 'mezze-platter', cat: 'starters', en: 'Mezze Platter', ar: 'طبق المزة', dEn: 'Hummus, moutabal, falafel, grilled halloumi and warm Arabic bread to share.', dAr: 'حمص ومتبّل وفلافل وحلوم مشوي مع خبز عربي دافئ للمشاركة.', price: 58, kcal: 980, allergens: ['gluten', 'dairy'], tags: ['vegetarian', 'bestSeller'], prep: 12, sizes: [size('for-2', 'For two', 'لشخصين', 58, 980), size('for-4', 'For four', 'لأربعة أشخاص', 98, 1890)], groups: [G.dips], popularity: 520, ageDays: 400 },
  { id: 'lentil-soup', cat: 'starters', en: 'Lentil Soup', ar: 'شوربة العدس', dEn: 'Slow-cooked red lentils with cumin, lemon and crispy croutons.', dAr: 'عدس أحمر مطهو ببطء مع الكمون والليمون وقطع الخبز المقرمشة.', price: 24, kcal: 290, allergens: ['gluten'], tags: ['vegan'], prep: 8, popularity: 180, ageDays: 400 },
  { id: 'chicken-tenders', cat: 'starters', en: 'Crispy Chicken Tenders', ar: 'أصابع الدجاج المقرمشة', dEn: 'Buttermilk-brined chicken tenders, golden and crunchy, with your choice of dip.', dAr: 'قطع دجاج متبّلة باللبن ومقرمشة بلون ذهبي مع الصلصة التي تختارها.', price: 38, kcal: 610, allergens: ['gluten', 'eggs', 'dairy'], prep: 12, groups: [G.dip], popularity: 240, ageDays: 320 },
  { id: 'spicy-wings', cat: 'starters', en: 'Chicken Wings', ar: 'أجنحة الدجاج', dEn: 'Crispy wings tossed in your choice of sauce, served with blue cheese dip and celery.', dAr: 'أجنحة مقرمشة بالصلصة التي تختارها مع صلصة الجبن الأزرق والكرفس.', price: 36, kcal: 640, allergens: ['dairy', 'soy'], tags: ['spicy', 'bestSeller'], prep: 15, sizes: [size('6pc', '6 pieces', '6 قطع', 36, 640), size('12pc', '12 pieces', '12 قطعة', 62, 1260)], groups: [G.wingSauce, G.spice], popularity: 450, ageDays: 350 },
  { id: 'truffle-fries', cat: 'starters', en: 'Truffle Parmesan Fries', ar: 'بطاطس بالترافل والبارميزان', dEn: 'Skin-on fries with truffle oil, parmesan and parsley.', dAr: 'بطاطس مقلية بقشرها مع زيت الترافل والبارميزان والبقدونس.', price: 28, kcal: 520, allergens: ['dairy'], tags: ['vegetarian', 'glutenFree', 'bestSeller'], prep: 8, sizes: [size('regular', 'Regular', 'عادي', 28, 520), size('large', 'Large', 'كبير', 36, 760)], popularity: 610, ageDays: 380 },
  { id: 'loaded-fries', cat: 'starters', en: 'Loaded Cheese Fries', ar: 'بطاطس محمّلة بالجبن', dEn: 'Fries smothered in cheddar sauce with jalapeños and crispy beef bacon.', dAr: 'بطاطس مغطاة بصلصة الشيدر مع الهالبينو ولحم مقدد بقري مقرمش.', price: 34, kcal: 820, allergens: ['dairy'], tags: ['spicy'], prep: 10, popularity: 200, ageDays: 150 },

  // Salads & bowls
  { id: 'rainbow-buddha-bowl', cat: 'salads', en: 'Rainbow Buddha Bowl', ar: 'وعاء بوذا الملوّن', dEn: 'Avocado, roasted sweet potato, chickpeas, red cabbage and cherry tomatoes with lemon tahini.', dAr: 'أفوكادو وبطاطا حلوة مشوية وحمص وملفوف أحمر وطماطم كرزية مع صلصة الطحينة بالليمون.', price: 48, kcal: 560, tags: ['vegan', 'glutenFree', 'chefsPick'], prep: 10, groups: [G.saladProtein], popularity: 310, ageDays: 200 },
  { id: 'caesar-salad', cat: 'salads', en: 'Classic Caesar', ar: 'سلطة سيزر الكلاسيكية', dEn: 'Crisp romaine, shaved parmesan, garlic croutons and our house Caesar dressing.', dAr: 'خس روماني مقرمش وبارميزان وخبز محمّص بالثوم مع صلصة سيزر الخاصة بنا.', price: 38, kcal: 420, allergens: ['gluten', 'dairy', 'eggs', 'seafood'], tags: ['bestSeller'], prep: 8, groups: [G.saladProtein], popularity: 480, ageDays: 400 },
  { id: 'grilled-chicken-bowl', cat: 'salads', en: 'Grilled Chicken Power Bowl', ar: 'وعاء الدجاج المشوي', dEn: 'Grilled chicken, quinoa, boiled egg, sweet corn, cucumber and crunchy greens.', dAr: 'دجاج مشوي وكينوا وبيض مسلوق وذرة حلوة وخيار وخضار ورقية مقرمشة.', price: 49, kcal: 590, allergens: ['eggs'], tags: ['glutenFree'], prep: 12, groups: [G.dressing], popularity: 290, ageDays: 220 },
  { id: 'goat-cheese-rocket', cat: 'salads', en: 'Goat Cheese & Rocket', ar: 'سلطة جبن الماعز والجرجير', dEn: 'Warm goat cheese, wild rocket, cherry tomatoes and candied walnuts with balsamic glaze.', dAr: 'جبن ماعز دافئ وجرجير بري وطماطم كرزية وجوز مكرمل مع صلصة البلسميك.', price: 44, kcal: 470, allergens: ['dairy', 'nuts'], tags: ['vegetarian', 'glutenFree'], prep: 10, popularity: 150, ageDays: 260 },
  { id: 'garden-crunch', cat: 'salads', en: 'Garden Crunch Salad', ar: 'سلطة الحديقة المقرمشة', dEn: 'Seasonal leaves, radish, carrot ribbons, avocado and toasted seeds with citrus dressing.', dAr: 'أوراق موسمية وفجل وشرائح جزر وأفوكادو وبذور محمّصة مع صلصة الحمضيات.', price: 36, kcal: 310, tags: ['vegan', 'glutenFree'], prep: 8, groups: [G.saladProtein], popularity: 120, ageDays: 240 },
  { id: 'quinoa-power-plate', cat: 'salads', en: 'Quinoa & Green Bean Plate', ar: 'طبق الكينوا والفاصوليا', dEn: 'Herbed quinoa, charred green beans, cherry tomatoes and pumpkin seeds.', dAr: 'كينوا بالأعشاب وفاصوليا خضراء محمّرة وطماطم كرزية وبذور اليقطين.', price: 39, kcal: 430, tags: ['vegan', 'glutenFree', 'new'], prep: 10, popularity: 70, ageDays: 9 },
  { id: 'mason-jar-salad', cat: 'salads', en: 'Mason Jar Salad', ar: 'سلطة الجرّة', dEn: 'Layers of lentils, roasted peppers, feta, cucumber and greens — shake it and enjoy.', dAr: 'طبقات من العدس والفلفل المشوي وجبن الفيتا والخيار والخضار — رُجّها واستمتع.', price: 34, kcal: 380, allergens: ['dairy'], tags: ['vegetarian'], prep: 6, popularity: 95, ageDays: 180 },
  { id: 'asian-sesame-slaw', cat: 'salads', en: 'Asian Sesame Slaw', ar: 'سلطة الملفوف الآسيوية بالسمسم', dEn: 'Shredded cabbage, carrot, edamame and fresh herbs in a soy–ginger dressing.', dAr: 'ملفوف مبشور وجزر وإدامامي وأعشاب طازجة بصلصة الصويا والزنجبيل.', price: 33, kcal: 290, allergens: ['soy'], tags: ['vegan', 'spicy'], prep: 8, groups: [G.saladProtein], popularity: 110, ageDays: 190 },

  // Grills
  { id: 'ribeye-steak', cat: 'grills', en: 'Ribeye Steak 300g', ar: 'ستيك ريب آي 300 غ', dEn: 'Grain-fed Australian ribeye, chargrilled and served with your choice of side and sauce.', dAr: 'ريب آي أسترالي متغذٍّ على الحبوب، مشوي على الفحم ويُقدّم مع الطبق الجانبي والصلصة التي تختارها.', price: 165, kcal: 980, allergens: ['dairy'], tags: ['chefsPick', 'glutenFree'], prep: 25, groups: [G.doneness, G.steakSauce, G.side], popularity: 260, ageDays: 400 },
  { id: 'steak-frites', cat: 'grills', en: 'Steak Frites', ar: 'ستيك مع البطاطس', dEn: 'Flank steak with herb butter and a mountain of skinny fries.', dAr: 'ستيك فلانك مع زبدة الأعشاب وكومة من البطاطس الرفيعة المقلية.', price: 98, kcal: 920, allergens: ['dairy'], prep: 20, groups: [G.doneness], popularity: 210, ageDays: 330 },
  { id: 'grilled-salmon', cat: 'grills', en: 'Grilled Norwegian Salmon', ar: 'سلمون نرويجي مشوي', dEn: 'Salmon fillet with lemon butter, wild rice and seasonal greens.', dAr: 'فيليه سلمون مع زبدة الليمون والأرز البري والخضار الموسمية.', price: 89, kcal: 640, allergens: ['seafood', 'dairy'], tags: ['glutenFree'], prep: 18, groups: [G.side], popularity: 230, ageDays: 360 },
  { id: 'seared-hammour', cat: 'grills', en: 'Seared Hammour', ar: 'هامور مشوي', dEn: 'Local hammour with saffron sauce, herb salad and pomegranate.', dAr: 'سمك هامور محلي مع صلصة الزعفران وسلطة الأعشاب والرمّان.', price: 92, kcal: 520, allergens: ['seafood', 'dairy'], tags: ['glutenFree'], prep: 20, soldOut: true, popularity: 140, ageDays: 240 },
  { id: 'lemon-herb-chicken', cat: 'grills', en: 'Lemon Herb Half Chicken', ar: 'نصف دجاجة بالليمون والأعشاب', dEn: 'Marinated half chicken, chargrilled with lemon, garlic and rosemary.', dAr: 'نصف دجاجة متبّلة ومشوية على الفحم مع الليمون والثوم وإكليل الجبل.', price: 62, kcal: 780, tags: ['glutenFree'], prep: 25, groups: [G.side, G.dips], popularity: 270, ageDays: 390 },
  { id: 'shish-tawook', cat: 'grills', en: 'Shish Tawook', ar: 'شيش طاووق', dEn: 'Yoghurt-marinated chicken skewers with garlic toum, pickles and Arabic bread.', dAr: 'أسياخ دجاج متبّلة بالزبادي مع الثومية والمخللات والخبز العربي.', price: 54, kcal: 690, allergens: ['dairy', 'gluten'], tags: ['bestSeller'], prep: 18, groups: [G.spice, G.dips], popularity: 560, ageDays: 400 },
  { id: 'mixed-grill-platter', cat: 'grills', en: 'Mixed Grill for Two', ar: 'مشاوي مشكّلة لشخصين', dEn: 'Lamb kofta, shish tawook, lamb chops and beef tikka with grilled vegetables, rice and dips.', dAr: 'كفتة ضأن وشيش طاووق وريش ضأن وتكّة لحم مع خضار مشوية وأرز وصلصات.', price: 169, kcal: 2100, allergens: ['dairy', 'gluten'], tags: ['bestSeller'], prep: 30, groups: [G.dips], window: { from: '12:00', to: '23:00' }, popularity: 380, ageDays: 120, combo: true },
  { id: 'smoked-beef-ribs', cat: 'grills', en: 'Smoked Beef Short Ribs', ar: 'أضلاع لحم بقري مدخّنة', dEn: '12-hour smoked beef ribs glazed with our house BBQ sauce, with charred tomatoes.', dAr: 'أضلاع لحم بقري مدخّنة لمدة 12 ساعة ومغطاة بصلصة الباربكيو الخاصة بنا مع طماطم مشوية.', price: 128, kcal: 1150, allergens: ['soy'], prep: 20, groups: [G.side], popularity: 190, ageDays: 210 },
  { id: 'paneer-tikka', cat: 'grills', en: 'Paneer Tikka Skillet', ar: 'مقلاة بانير تكّا', dEn: 'Tandoori-spiced paneer with peppers, onions, basil and naan crisps.', dAr: 'جبن بانير بتوابل التندوري مع الفلفل والبصل والريحان ورقائق النان.', price: 52, kcal: 610, allergens: ['dairy', 'gluten'], tags: ['vegetarian', 'spicy', 'new'], prep: 18, groups: [G.spice], popularity: 85, ageDays: 4 },
  { id: 'chefs-signature-lamb', cat: 'grills', en: "Chef's Signature Lamb Loin", ar: 'لحم الضأن المميّز من الشيف', dEn: 'Roasted lamb loin, saffron jus, pistachio crumble and baby beetroot. Dinner only.', dAr: 'لحم ضأن محمّص مع صلصة الزعفران وفتات الفستق والشمندر الصغير. للعشاء فقط.', price: 145, kcal: 720, allergens: ['dairy', 'nuts'], tags: ['chefsPick'], prep: 28, groups: [G.doneness], window: { from: '18:00', to: '23:30' }, popularity: 160, ageDays: 60 },

  // Burgers & wraps
  { id: 'smash-burger', cat: 'burgers', en: 'Classic Smash Burger', ar: 'برجر سماش كلاسيكي', dEn: 'Smashed Angus patty, American cheese, pickles, onions and our house sauce.', dAr: 'قرص لحم أنغوس مضغوط مع جبن أمريكي ومخلل وبصل وصلصتنا الخاصة.', price: 45, kcal: 760, allergens: ['gluten', 'dairy', 'eggs'], tags: ['bestSeller'], prep: 15, sizes: [size('single', 'Single', 'فردي', 45, 760), size('double', 'Double', 'مزدوج', 59, 1080)], groups: [G.bread, G.burgerExtras], popularity: 640, ageDays: 400 },
  { id: 'double-cheese-burger', cat: 'burgers', en: 'Double Cheeseburger', ar: 'دبل تشيز برجر', dEn: 'Two beef patties, double cheddar, caramelised onions and mustard mayo.', dAr: 'قرصا لحم بقري مع شيدر مضاعف وبصل مكرمل ومايونيز بالخردل.', price: 58, kcal: 1180, allergens: ['gluten', 'dairy', 'eggs'], prep: 15, groups: [G.bread, G.burgerExtras], popularity: 330, ageDays: 370 },
  { id: 'tower-burger', cat: 'burgers', en: 'Tower Burger', ar: 'برجر البرج', dEn: 'Triple patty, smoked beef bacon, red cabbage slaw and BBQ glaze — bring an appetite.', dAr: 'ثلاثة أقراص لحم مع لحم مقدد بقري مدخّن وسلطة الملفوف الأحمر وصلصة الباربكيو — تعال جائعاً.', price: 72, kcal: 1450, allergens: ['gluten', 'dairy', 'eggs', 'soy'], tags: ['new'], prep: 18, groups: [G.bread, G.burgerExtras], popularity: 120, ageDays: 3 },
  { id: 'truffle-mushroom-burger', cat: 'burgers', en: 'Truffle Mushroom Burger', ar: 'برجر الفطر بالترافل', dEn: 'Wagyu patty, sautéed mushrooms, Swiss cheese and truffle aioli.', dAr: 'قرص لحم واغيو مع فطر سوتيه وجبن سويسري وأيولي الترافل.', price: 64, kcal: 890, allergens: ['gluten', 'dairy', 'eggs'], tags: ['chefsPick'], prep: 15, groups: [G.bread, G.burgerExtras], popularity: 280, ageDays: 230 },
  { id: 'beef-bacon-burger', cat: 'burgers', en: 'Beef Bacon Burger', ar: 'برجر اللحم المقدد البقري', dEn: 'Angus beef, crispy beef bacon, cheddar, lettuce and tomato.', dAr: 'لحم أنغوس مع لحم مقدد بقري مقرمش وشيدر وخس وطماطم.', price: 55, kcal: 940, allergens: ['gluten', 'dairy', 'eggs'], prep: 15, groups: [G.bread, G.burgerExtras], popularity: 250, ageDays: 300 },
  { id: 'burger-meal', cat: 'burgers', en: 'Smash Burger Meal', ar: 'وجبة برجر سماش', dEn: 'Our classic smash burger with a side and a drink. Better together.', dAr: 'برجر السماش الكلاسيكي مع طبق جانبي ومشروب. ألذّ معاً.', price: 59, kcal: 1250, allergens: ['gluten', 'dairy', 'eggs'], prep: 15, groups: [G.bread, G.comboSide, G.comboDrink], popularity: 420, ageDays: 90, combo: true },
  { id: 'shawarma-wrap', cat: 'burgers', en: 'Chicken Shawarma Wrap', ar: 'لفافة شاورما الدجاج', dEn: 'Spit-roasted chicken, garlic toum, pickles and fries rolled in saj bread.', dAr: 'دجاج مشوي على السيخ مع الثومية والمخلل والبطاطس ملفوف بخبز الصاج.', price: 29, kcal: 640, allergens: ['gluten', 'eggs'], tags: ['bestSeller'], prep: 10, groups: [G.spice], popularity: 590, ageDays: 400 },
  { id: 'halloumi-wrap', cat: 'burgers', en: 'Grilled Halloumi Wrap', ar: 'لفافة الحلوم المشوي', dEn: 'Halloumi, roasted peppers, rocket and basil pesto in a toasted tortilla.', dAr: 'حلوم مع فلفل مشوي وجرجير وبيستو الريحان في خبز تورتيلا محمّص.', price: 32, kcal: 560, allergens: ['gluten', 'dairy', 'nuts'], tags: ['vegetarian', 'new'], prep: 10, popularity: 60, ageDays: 8 },

  // Pasta & pizza
  { id: 'penne-arrabbiata', cat: 'pasta', en: 'Penne Arrabbiata', ar: 'بيني أرابياتا', dEn: 'Penne in a spicy tomato and garlic sauce with fresh basil.', dAr: 'بيني بصلصة الطماطم والثوم الحارة مع الريحان الطازج.', price: 42, kcal: 610, allergens: ['gluten'], tags: ['vegan', 'spicy'], prep: 15, groups: [G.pasta, G.pastaExtras], popularity: 230, ageDays: 400 },
  { id: 'spaghetti-carbonara', cat: 'pasta', en: 'Spaghetti Carbonara', ar: 'سباغيتي كاربونارا', dEn: 'Silky egg and parmesan sauce with crispy beef bacon and cracked black pepper.', dAr: 'صلصة ناعمة بالبيض والبارميزان مع لحم مقدد بقري مقرمش وفلفل أسود مطحون.', price: 52, kcal: 880, allergens: ['gluten', 'dairy', 'eggs'], prep: 15, groups: [G.pastaExtras], popularity: 260, ageDays: 400 },
  { id: 'prawn-linguine', cat: 'pasta', en: 'Prawn & Cherry Tomato Linguine', ar: 'لينغويني بالروبيان والطماطم الكرزية', dEn: 'Tiger prawns, cherry tomatoes, garlic and chili tossed in a light bisque.', dAr: 'روبيان نمر وطماطم كرزية وثوم وفلفل حار بصلصة بيسك خفيفة.', price: 74, kcal: 720, allergens: ['gluten', 'seafood', 'dairy'], tags: ['bestSeller', 'chefsPick', 'spicy'], prep: 18, groups: [G.pastaExtras], popularity: 440, ageDays: 280 },
  { id: 'mushroom-tagliatelle', cat: 'pasta', en: 'Wild Mushroom Tagliatelle', ar: 'تالياتيلي بالفطر البري', dEn: 'Fresh egg tagliatelle with wild mushrooms, cream and aged parmesan.', dAr: 'تالياتيلي طازجة بالبيض مع فطر بري وكريمة وبارميزان معتّق.', price: 56, kcal: 840, allergens: ['gluten', 'dairy', 'eggs'], tags: ['vegetarian'], prep: 16, popularity: 170, ageDays: 260 },
  { id: 'penne-alfredo', cat: 'pasta', en: 'Chicken Penne Alfredo', ar: 'بيني ألفريدو بالدجاج', dEn: 'Grilled chicken and penne in a rich parmesan cream sauce.', dAr: 'دجاج مشوي وبيني بصلصة كريمة البارميزان الغنية.', price: 54, kcal: 910, allergens: ['gluten', 'dairy'], prep: 15, groups: [G.pasta], popularity: 300, ageDays: 400 },
  { id: 'pesto-farfalle', cat: 'pasta', en: 'Basil Pesto Farfalle', ar: 'فارفالي بصلصة البيستو', dEn: 'Farfalle with basil pesto, cherry tomatoes and toasted pine nuts.', dAr: 'فارفالي مع بيستو الريحان والطماطم الكرزية والصنوبر المحمّص.', price: 46, kcal: 690, allergens: ['gluten', 'dairy', 'nuts'], tags: ['vegetarian'], prep: 14, popularity: 130, ageDays: 210 },
  { id: 'veggie-pizza', cat: 'pasta', en: 'Garden Veggie Pizza', ar: 'بيتزا الخضار', dEn: 'Stone-baked pizza with mozzarella, peppers, red onion, tomatoes and olives.', dAr: 'بيتزا مخبوزة على الحجر مع موزاريلا وفلفل وبصل أحمر وطماطم وزيتون.', price: 52, kcal: 980, allergens: ['gluten', 'dairy'], tags: ['vegetarian'], prep: 18, sizes: [size('medium', 'Medium 12″', 'وسط 12″', 52, 980), size('large', 'Large 14″', 'كبير 14″', 64, 1320)], groups: [G.crust, G.pizzaToppings], popularity: 270, ageDays: 300 },

  // Desserts
  { id: 'ny-cheesecake', cat: 'desserts', en: 'New York Cheesecake', ar: 'تشيز كيك نيويورك', dEn: 'Baked vanilla cheesecake on a buttery biscuit base.', dAr: 'تشيز كيك الفانيليا المخبوز على قاعدة بسكويت بالزبدة.', price: 32, kcal: 480, allergens: ['gluten', 'dairy', 'eggs'], tags: ['vegetarian'], prep: 4, popularity: 210, ageDays: 400 },
  { id: 'blueberry-cheesecake', cat: 'desserts', en: 'Blueberry Cheesecake', ar: 'تشيز كيك التوت الأزرق', dEn: 'Creamy cheesecake with a glossy blueberry compote.', dAr: 'تشيز كيك كريمي مع كومبوت التوت الأزرق اللامع.', price: 34, kcal: 500, allergens: ['gluten', 'dairy', 'eggs'], tags: ['vegetarian'], prep: 4, popularity: 160, ageDays: 300 },
  { id: 'tiramisu', cat: 'desserts', en: 'Tiramisu', ar: 'تيراميسو', dEn: 'Espresso-soaked ladyfingers, mascarpone cream and cocoa. Alcohol-free.', dAr: 'بسكويت مشبع بالإسبريسو مع كريمة الماسكاربوني والكاكاو. خالٍ من الكحول.', price: 36, kcal: 450, allergens: ['gluten', 'dairy', 'eggs'], tags: ['vegetarian'], prep: 4, popularity: 230, ageDays: 400 },
  { id: 'fudge-brownie', cat: 'desserts', en: 'Warm Fudge Brownie', ar: 'براوني دافئ بالفدج', dEn: 'Dark chocolate brownie with hot fudge sauce.', dAr: 'براوني بالشوكولاتة الداكنة مع صلصة الفدج الساخنة.', price: 28, kcal: 520, allergens: ['gluten', 'dairy', 'eggs', 'nuts'], tags: ['vegetarian'], prep: 6, groups: [G.iceCream], popularity: 250, ageDays: 350 },
  { id: 'chocolate-fudge-cake', cat: 'desserts', en: 'Chocolate Fudge Cake', ar: 'كيكة الشوكولاتة بالفدج', dEn: 'Three layers of moist chocolate sponge and silky ganache.', dAr: 'ثلاث طبقات من كيك الشوكولاتة الطري مع غاناش ناعم.', price: 38, kcal: 610, allergens: ['gluten', 'dairy', 'eggs'], tags: ['vegetarian', 'bestSeller'], prep: 4, groups: [G.iceCream], popularity: 470, ageDays: 400 },
  { id: 'black-forest-cake', cat: 'desserts', en: 'Black Forest Cake', ar: 'كيكة الغابة السوداء', dEn: 'Chocolate sponge, whipped cream and sour cherries.', dAr: 'كيك الشوكولاتة مع كريمة مخفوقة وكرز حامض.', price: 36, kcal: 560, allergens: ['gluten', 'dairy', 'eggs'], tags: ['vegetarian'], prep: 4, soldOut: true, popularity: 140, ageDays: 280 },
  { id: 'raspberry-layer-cake', cat: 'desserts', en: 'Raspberry Vanilla Layer Cake', ar: 'كيكة الفانيليا بالتوت الأحمر', dEn: 'Vanilla sponge with raspberry jam, cream and fresh raspberries.', dAr: 'كيك الفانيليا مع مربى التوت الأحمر والكريمة والتوت الطازج.', price: 36, kcal: 490, allergens: ['gluten', 'dairy', 'eggs'], tags: ['vegetarian', 'new'], prep: 4, popularity: 75, ageDays: 5 },
  { id: 'lemon-meringue-tart', cat: 'desserts', en: 'Lemon Meringue Tart', ar: 'تارت الليمون بالميرينغ', dEn: 'Zesty lemon curd under a cloud of torched Italian meringue.', dAr: 'كريمة الليمون المنعشة تحت سحابة من الميرينغ الإيطالي المحمّص.', price: 30, kcal: 410, allergens: ['gluten', 'dairy', 'eggs'], tags: ['vegetarian'], prep: 4, popularity: 110, ageDays: 220 },
  { id: 'caramel-sundae', cat: 'desserts', en: 'Salted Caramel Sundae', ar: 'آيس كريم بالكراميل المملّح', dEn: 'Vanilla ice cream, brownie bites and warm salted caramel.', dAr: 'آيس كريم الفانيليا مع قطع البراوني والكراميل المملّح الدافئ.', price: 32, kcal: 580, allergens: ['gluten', 'dairy', 'eggs', 'nuts'], tags: ['vegetarian'], prep: 5, popularity: 190, ageDays: 310 },

  // Drinks
  { id: 'iced-latte', cat: 'drinks', en: 'Spanish Iced Latte', ar: 'لاتيه مثلج إسباني', dEn: 'Double espresso, condensed milk and cold milk over ice.', dAr: 'إسبريسو مزدوج مع حليب مكثّف وحليب بارد على الثلج.', price: 18, kcal: 240, allergens: ['dairy'], tags: ['bestSeller'], prep: 4, sizes: [size('small', 'Small', 'صغير', 18, 180), size('medium', 'Medium', 'وسط', 21, 240), size('large', 'Large', 'كبير', 24, 310)], groups: [G.milk, G.coffeeExtras], popularity: 600, ageDays: 400 },
  { id: 'flat-white', cat: 'drinks', en: 'Flat White', ar: 'فلات وايت', dEn: 'Velvety microfoam poured over a double ristretto.', dAr: 'رغوة حليب مخملية فوق ريستريتو مزدوج.', price: 16, kcal: 120, allergens: ['dairy'], prep: 4, sizes: [size('small', 'Small', 'صغير', 16, 90), size('medium', 'Medium', 'وسط', 19, 120), size('large', 'Large', 'كبير', 22, 160)], groups: [G.milk, G.coffeeExtras, G.sweetness], popularity: 280, ageDays: 400 },
  { id: 'cappuccino', cat: 'drinks', en: 'Cappuccino', ar: 'كابتشينو', dEn: 'Espresso with steamed milk and a thick, airy foam.', dAr: 'إسبريسو مع حليب مبخّر ورغوة كثيفة خفيفة.', price: 15, kcal: 110, allergens: ['dairy'], prep: 4, sizes: [size('small', 'Small', 'صغير', 15, 80), size('medium', 'Medium', 'وسط', 18, 110), size('large', 'Large', 'كبير', 21, 150)], groups: [G.milk, G.coffeeExtras, G.sweetness], popularity: 260, ageDays: 400 },
  { id: 'strawberry-cooler', cat: 'drinks', en: 'Strawberry Lime Cooler', ar: 'مشروب الفراولة والليمون المنعش', dEn: 'Fresh strawberries, lime and mint topped with sparkling water.', dAr: 'فراولة طازجة وليمون ونعناع مع مياه فوّارة.', price: 22, kcal: 130, tags: ['vegan', 'glutenFree'], prep: 4, sizes: [size('regular', 'Regular', 'عادي', 22, 130), size('large', 'Large', 'كبير', 27, 180)], groups: [G.sweetness], popularity: 200, ageDays: 150 },
  { id: 'mango-juice', cat: 'drinks', en: 'Fresh Mango Juice', ar: 'عصير مانجو طازج', dEn: 'Alphonso mango blended to order — no added sugar.', dAr: 'مانجو ألفونسو طازجة تُعصر عند الطلب — بدون سكر مضاف.', price: 22, kcal: 210, tags: ['vegan', 'glutenFree'], prep: 4, sizes: [size('regular', 'Regular', 'عادي', 22, 210), size('large', 'Large', 'كبير', 27, 290)], soldOut: true, popularity: 240, ageDays: 400 },
  { id: 'virgin-mojito', cat: 'drinks', en: 'Virgin Mojito', ar: 'موهيتو', dEn: 'Muddled mint and lime with soda and crushed ice.', dAr: 'نعناع وليمون مهروسان مع الصودا والثلج المجروش.', price: 22, kcal: 120, tags: ['vegan', 'glutenFree', 'bestSeller'], prep: 4, sizes: [size('regular', 'Regular', 'عادي', 22, 120), size('large', 'Large', 'كبير', 27, 170)], groups: [G.mojitoFlavour], popularity: 520, ageDays: 400 },
  { id: 'iced-lemon-tea', cat: 'drinks', en: 'Iced Lemon Tea', ar: 'شاي مثلّج بالليمون', dEn: 'Black tea brewed in-house with lemon and a hint of mint.', dAr: 'شاي أسود يُحضّر لدينا مع الليمون ولمسة من النعناع.', price: 16, kcal: 90, tags: ['vegan', 'glutenFree'], prep: 3, sizes: [size('regular', 'Regular', 'عادي', 16, 90), size('large', 'Large', 'كبير', 20, 130)], groups: [G.sweetness], popularity: 230, ageDays: 400 },
  { id: 'berry-smoothie', cat: 'drinks', en: 'Berry Blast Smoothie', ar: 'سموذي التوت', dEn: 'Strawberries, blueberries, banana and yogurt.', dAr: 'فراولة وتوت أزرق وموز وزبادي.', price: 26, kcal: 260, allergens: ['dairy'], tags: ['vegetarian', 'glutenFree'], prep: 5, sizes: [size('regular', 'Regular', 'عادي', 26, 260), size('large', 'Large', 'كبير', 31, 350)], popularity: 180, ageDays: 260 },
  { id: 'smoothie-trio', cat: 'drinks', en: 'Fresh Smoothie', ar: 'سموذي طازج', dEn: 'Pick your flavour — blended with ice and a splash of coconut water.', dAr: 'اختر النكهة — ممزوجة بالثلج ورشّة من ماء جوز الهند.', price: 26, kcal: 230, tags: ['vegan', 'glutenFree', 'new'], prep: 5, sizes: [size('regular', 'Regular', 'عادي', 26, 230), size('large', 'Large', 'كبير', 31, 320)], groups: [G.smoothieFlavour], popularity: 65, ageDays: 2 },
  { id: 'oreo-freakshake', cat: 'drinks', en: 'Cookies & Cream Freakshake', ar: 'ميلك شيك الكوكيز والكريمة', dEn: 'Thick vanilla shake, crushed cookies, whipped cream and chocolate drizzle.', dAr: 'ميلك شيك فانيليا كثيف مع بسكويت مطحون وكريمة مخفوقة وصلصة الشوكولاتة.', price: 34, kcal: 890, allergens: ['gluten', 'dairy', 'soy'], tags: ['vegetarian'], prep: 6, popularity: 210, ageDays: 200 },
  { id: 'signature-mocktail', cat: 'drinks', en: 'Signature Mocktail', ar: 'موكتيل مميّز', dEn: "Our bar team's alcohol-free creation — passion fruit, lime and elderflower.", dAr: 'ابتكار خالٍ من الكحول من فريق المشروبات — باشن فروت وليمون وزهرة البلسان.', price: 29, kcal: 180, tags: ['vegan', 'glutenFree', 'chefsPick'], prep: 5, popularity: 150, ageDays: 100 },
]

const DAY = 86_400_000

/** Which kitchen station cooks each category (a few cold starters are overridden). */
const STATION_BY_CATEGORY: Record<string, MenuItem['station']> = {
  breakfast: 'grill',
  starters: 'grill',
  salads: 'cold',
  grills: 'grill',
  burgers: 'grill',
  pasta: 'grill',
  desserts: 'desserts',
  drinks: 'drinks',
}
const COLD_ITEMS = new Set(['mezze-platter', 'berry-yogurt-parfait'])

export function createMenu(now: number): { categories: MenuCategory[]; items: MenuItem[] } {
  const positions = new Map<string, number>()
  const items = DEFS.map<MenuItem>((d) => {
    const sizes = d.sizes ?? []
    const minPrice = sizes.length ? Math.min(...sizes.map((s) => s.price)) : d.price
    const categoryIndex = MENU_CATEGORIES.findIndex((c) => c.id === d.cat) + 1
    const position = (positions.get(d.cat) ?? 0) + 1
    positions.set(d.cat, position)
    return {
      id: d.id,
      code: String(categoryIndex * 100 + position),
      categoryId: d.cat,
      station: COLD_ITEMS.has(d.id) ? 'cold' : (STATION_BY_CATEGORY[d.cat] ?? 'grill'),
      nameEn: d.en,
      nameAr: d.ar,
      descriptionEn: d.dEn,
      descriptionAr: d.dAr,
      images: menuImages(d.id),
      price: minPrice,
      deliveryPrice: sizes.length ? Math.min(...sizes.map((s) => s.deliveryPrice)) : dp(d.price),
      calories: sizes[0]?.calories ?? d.kcal,
      allergens: d.allergens ?? [],
      tags: d.tags ?? [],
      prepMinutes: d.prep,
      isAvailable: !d.soldOut,
      availability: d.window ?? null,
      sizes,
      modifierGroups: d.groups ?? [],
      popularity: d.popularity,
      createdAt: new Date(now - d.ageDays * DAY).toISOString(),
      isCombo: Boolean(d.combo),
    }
  })
  return { categories: MENU_CATEGORIES, items }
}

export function createOffers(): Offer[] {
  const image = (key: string) => menuImages(key)[0] ?? null
  return [
    {
      id: 'offer-grill',
      kind: 'combo',
      titleEn: 'Mixed grill for two',
      titleAr: 'مشاوي مشكّلة لشخصين',
      subtitleEn: 'Four grills, rice & dips · AED 169',
      subtitleAr: 'أربعة أنواع مشاوي مع أرز وصلصات · 169 د.إ',
      image: image('mixed-grill-platter'),
      itemId: 'mixed-grill-platter',
      promoCode: null,
    },
    {
      id: 'offer-welcome',
      kind: 'promo',
      titleEn: '10% off your first order',
      titleAr: 'خصم 10٪ على طلبك الأول',
      subtitleEn: 'Use code WELCOME10 · orders over AED 50',
      subtitleAr: 'استخدم الرمز WELCOME10 · للطلبات فوق 50 د.إ',
      image: image('smash-burger'),
      itemId: null,
      promoCode: 'WELCOME10',
    },
    {
      id: 'offer-meal',
      kind: 'combo',
      titleEn: 'Smash burger meal',
      titleAr: 'وجبة برجر سماش',
      subtitleEn: 'Burger + side + drink · AED 59',
      subtitleAr: 'برجر + طبق جانبي + مشروب · 59 د.إ',
      image: image('burger-meal'),
      itemId: 'burger-meal',
      promoCode: null,
    },
    {
      id: 'offer-delivery',
      kind: 'delivery',
      titleEn: 'Free delivery over AED 150',
      titleAr: 'توصيل مجاني فوق 150 د.إ',
      subtitleEn: 'Downtown, Business Bay, Marina & JBR',
      subtitleAr: 'وسط المدينة والخليج التجاري ومارينا وجي بي آر',
      image: image('mezze-platter'),
      itemId: null,
      promoCode: null,
    },
    {
      id: 'offer-family',
      kind: 'promo',
      titleEn: 'AED 25 off family orders',
      titleAr: 'خصم 25 د.إ على طلبات العائلة',
      subtitleEn: 'Code FAMILY25 · orders over AED 200',
      subtitleAr: 'الرمز FAMILY25 · للطلبات فوق 200 د.إ',
      image: image('veggie-pizza'),
      itemId: null,
      promoCode: 'FAMILY25',
    },
  ]
}
