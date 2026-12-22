/**
 * Static catalogue for the back office: suppliers, ingredients, sub-recipes and the recipe of
 * every menu item. Quantities are per portion (sub-recipes: per batch) in the unit given,
 * which defaults to the ingredient's stock unit. Generated history lives in back-office.ts.
 */
import type {
  IngredientCategory,
  MeasureUnit,
  PurchaseUnit,
  StockUnit,
  StorageType,
} from '@/features/inventory/schemas/inventory.schema'
import type { PaymentTerms } from '@/features/suppliers/schemas/supplier.schema'

/* ─── Suppliers ─────────────────────────────────────────────────────────── */

export interface SupplierDef {
  key: string
  en: string
  ar: string
  contact: string
  phone: string
  email: string
  trn: string
  address: string
  categories: IngredientCategory[]
  terms: PaymentTerms
  rating: number
  /** Delivery weekdays (0 = Sunday) */
  days: number[]
}

// prettier-ignore
export const SUPPLIER_DEFS: SupplierDef[] = [
  { key: 'meats', en: 'Emirates Prime Meats', ar: 'الإمارات للحوم الممتازة', contact: 'Rashid Al Marri', phone: '+97142851100', email: 'orders@primemeats.example.ae', trn: '100293847500003', address: 'Al Qusais Industrial Area 2, Dubai', categories: ['meat', 'poultry'], terms: 'net30', rating: 4.6, days: [0, 3] },
  { key: 'ocean', en: 'Ocean Catch Seafood', ar: 'صيد المحيط للمأكولات البحرية', contact: 'Joseph Mathew', phone: '+97143331820', email: 'sales@oceancatch.example.ae', trn: '100384756200003', address: 'Deira Waterfront Market, Dubai', categories: ['seafood'], terms: 'net15', rating: 4.2, days: [1, 4] },
  { key: 'dairy', en: 'Al Noor Dairy Farms', ar: 'مزارع النور للألبان', contact: 'Fatima Al Suwaidi', phone: '+97148847200', email: 'b2b@alnoordairy.example.ae', trn: '100475619300003', address: 'Al Awir, Dubai', categories: ['dairy'], terms: 'net30', rating: 4.8, days: [0, 2, 4] },
  { key: 'fresh', en: 'Gulf Fresh Produce', ar: 'خضار الخليج الطازجة', contact: 'Imran Qureshi', phone: '+97143205566', email: 'orders@gulffresh.example.ae', trn: '100566728400003', address: 'Al Aweer Central Fruit & Vegetable Market, Dubai', categories: ['produce', 'herbs'], terms: 'net15', rating: 4.4, days: [0, 2, 4] },
  { key: 'fruit', en: 'Green Valley Fruits', ar: 'فواكه الوادي الأخضر', contact: 'Hassan Al Habsi', phone: '+97143209911', email: 'hello@greenvalley.example.ae', trn: '100657839500003', address: 'Al Aweer Market, Shop 112, Dubai', categories: ['fruit'], terms: 'cash', rating: 4.1, days: [1, 4] },
  { key: 'bakery', en: 'Golden Crust Bakery', ar: 'مخبز القشرة الذهبية', contact: 'Maria Santos', phone: '+97142673300', email: 'wholesale@goldencrust.example.ae', trn: '100748940600003', address: 'Al Quoz Industrial Area 3, Dubai', categories: ['bakery'], terms: 'net15', rating: 4.7, days: [0, 2, 4, 6] },
  { key: 'grain', en: 'Golden Grain Foodstuff', ar: 'الحبة الذهبية للمواد الغذائية', contact: 'Ahmed Farouk', phone: '+97142217788', email: 'sales@goldengrain.example.ae', trn: '100839051700003', address: 'Ras Al Khor Industrial Area 1, Dubai', categories: ['dryGoods'], terms: 'net60', rating: 4.3, days: [1] },
  { key: 'oils', en: 'Pure Oils & Sauces Trading', ar: 'بيور للزيوت والصلصات', contact: 'Vikram Nair', phone: '+97148812234', email: 'orders@pureoils.example.ae', trn: '100920162800003', address: 'Jebel Ali Industrial Area 1, Dubai', categories: ['oilsSauces'], terms: 'net30', rating: 4.0, days: [3] },
  { key: 'spice', en: 'Desert Spice Trading', ar: 'صحراء التوابل للتجارة', contact: 'Yousef Haddad', phone: '+97142264410', email: 'info@desertspice.example.ae', trn: '101011273900003', address: 'Spice Souk, Deira, Dubai', categories: ['spices'], terms: 'cash', rating: 4.5, days: [2] },
  { key: 'bev', en: 'Oasis Beverages', ar: 'الواحة للمشروبات', contact: 'Daniel Brooks', phone: '+97148856677', email: 'trade@oasisbev.example.ae', trn: '101102385000003', address: 'Dubai Investments Park 2, Dubai', categories: ['beverages', 'packaging'], terms: 'net30', rating: 3.9, days: [1, 4] },
  { key: 'coffee', en: 'Royal Bean Roasters', ar: 'رويال بين لتحميص القهوة', contact: 'Layla Mansour', phone: '+97143398800', email: 'cafe@royalbean.example.ae', trn: '101193496100003', address: 'Alserkal Avenue, Al Quoz, Dubai', categories: ['beverages'], terms: 'net15', rating: 4.9, days: [3] },
  { key: 'frozen', en: 'Polar Frozen Foods', ar: 'بولار للأغذية المجمدة', contact: 'Sergei Volkov', phone: '+97148879900', email: 'orders@polarfrozen.example.ae', trn: '101284507200003', address: 'Dubai Industrial City, Dubai', categories: ['frozen'], terms: 'net30', rating: 4.2, days: [2] },
]

/* ─── Ingredients ───────────────────────────────────────────────────────── */

/** [id, en, ar, category, stock unit, purchase unit, stock units per purchase unit, AED per purchase unit, supplier, shelf-life days, storage] */
type IngredientRow = [
  string,
  string,
  string,
  IngredientCategory,
  StockUnit,
  PurchaseUnit,
  number,
  number,
  string,
  number,
  StorageType,
]

// prettier-ignore
export const INGREDIENT_ROWS: IngredientRow[] = [
  // Meat & poultry
  ['beef-ribeye', 'Beef ribeye (Australian)', 'ريب آي بقري أسترالي', 'meat', 'g', 'kg', 1000, 115, 'meats', 7, 'chilled'],
  ['beef-flank', 'Beef flank steak', 'ستيك فلانك بقري', 'meat', 'g', 'kg', 1000, 68, 'meats', 7, 'chilled'],
  ['beef-mince', 'Beef mince 80/20', 'لحم بقري مفروم 80/20', 'meat', 'g', 'kg', 1000, 42, 'meats', 4, 'chilled'],
  ['beef-ribs', 'Beef short ribs', 'أضلاع بقري قصيرة', 'meat', 'g', 'kg', 1000, 78, 'meats', 7, 'chilled'],
  ['lamb-rack', 'Lamb rack', 'ريش غنم', 'meat', 'g', 'kg', 1000, 98, 'meats', 6, 'chilled'],
  ['beef-bacon', 'Beef bacon', 'لحم مقدد بقري', 'meat', 'g', 'pack', 1000, 55, 'meats', 21, 'chilled'],
  ['chicken-breast', 'Chicken breast fillet', 'فيليه صدر دجاج', 'poultry', 'g', 'kg', 1000, 28, 'meats', 4, 'chilled'],
  ['chicken-thigh', 'Chicken thigh (boneless)', 'أفخاذ دجاج بدون عظم', 'poultry', 'g', 'kg', 1000, 24, 'meats', 4, 'chilled'],
  ['chicken-half', 'Half chicken', 'نصف دجاجة', 'poultry', 'piece', 'box', 10, 125, 'meats', 4, 'chilled'],
  ['chicken-wings', 'Chicken wings', 'أجنحة دجاج', 'poultry', 'g', 'kg', 1000, 22, 'meats', 4, 'chilled'],
  ['eggs', 'Eggs (large)', 'بيض كبير', 'poultry', 'piece', 'tray', 30, 24, 'meats', 21, 'chilled'],
  // Seafood
  ['salmon-fillet', 'Norwegian salmon fillet', 'فيليه سلمون نرويجي', 'seafood', 'g', 'kg', 1000, 92, 'ocean', 3, 'chilled'],
  ['hammour-fillet', 'Hammour fillet', 'فيليه هامور', 'seafood', 'g', 'kg', 1000, 110, 'ocean', 3, 'chilled'],
  ['shrimp', 'Shrimp, peeled 16/20', 'روبيان مقشر 16/20', 'seafood', 'g', 'kg', 1000, 75, 'ocean', 120, 'frozen'],
  // Dairy
  ['milk-full', 'Full-cream milk', 'حليب كامل الدسم', 'dairy', 'ml', 'case', 12000, 66, 'dairy', 7, 'chilled'],
  ['milk-skimmed', 'Skimmed milk', 'حليب خالي الدسم', 'dairy', 'ml', 'case', 12000, 62, 'dairy', 7, 'chilled'],
  ['oat-milk', 'Oat milk (barista)', 'حليب الشوفان للباريستا', 'dairy', 'ml', 'case', 6000, 78, 'dairy', 180, 'dry'],
  ['almond-milk', 'Almond milk (barista)', 'حليب اللوز للباريستا', 'dairy', 'ml', 'case', 6000, 84, 'dairy', 180, 'dry'],
  ['cream', 'Cooking cream', 'كريمة الطبخ', 'dairy', 'ml', 'case', 12000, 132, 'dairy', 30, 'chilled'],
  ['whipping-cream', 'Whipping cream', 'كريمة الخفق', 'dairy', 'ml', 'case', 12000, 150, 'dairy', 30, 'chilled'],
  ['butter', 'Unsalted butter', 'زبدة غير مملحة', 'dairy', 'g', 'box', 5000, 175, 'dairy', 90, 'chilled'],
  ['cheddar', 'Cheddar slices', 'شرائح جبن شيدر', 'dairy', 'g', 'pack', 1000, 38, 'dairy', 60, 'chilled'],
  ['mozzarella', 'Mozzarella, shredded', 'موزاريلا مبشورة', 'dairy', 'g', 'bag', 2000, 64, 'dairy', 45, 'chilled'],
  ['parmesan', 'Parmesan', 'بارميزان', 'dairy', 'g', 'kg', 1000, 120, 'dairy', 120, 'chilled'],
  ['halloumi', 'Halloumi', 'حلوم', 'dairy', 'g', 'pack', 1000, 48, 'dairy', 60, 'chilled'],
  ['feta', 'Feta cheese', 'جبن فيتا', 'dairy', 'g', 'tin', 2000, 52, 'dairy', 60, 'chilled'],
  ['goat-cheese', 'Goat cheese log', 'جبن الماعز', 'dairy', 'g', 'kg', 1000, 95, 'dairy', 30, 'chilled'],
  ['cream-cheese', 'Cream cheese', 'جبن كريمي', 'dairy', 'g', 'tin', 2000, 70, 'dairy', 45, 'chilled'],
  ['greek-yogurt', 'Greek yogurt', 'زبادي يوناني', 'dairy', 'g', 'jar', 2000, 32, 'dairy', 21, 'chilled'],
  ['mascarpone', 'Mascarpone', 'ماسكاربوني', 'dairy', 'g', 'tin', 500, 30, 'dairy', 30, 'chilled'],
  ['paneer', 'Paneer', 'جبن بانير', 'dairy', 'g', 'kg', 1000, 45, 'dairy', 14, 'chilled'],
  // Produce & herbs
  ['tomato', 'Tomatoes', 'طماطم', 'produce', 'g', 'box', 6000, 30, 'fresh', 7, 'chilled'],
  ['cherry-tomato', 'Cherry tomatoes', 'طماطم كرزية', 'produce', 'g', 'box', 2000, 26, 'fresh', 7, 'chilled'],
  ['onion', 'Red onions', 'بصل أحمر', 'produce', 'g', 'sack', 10000, 28, 'fresh', 30, 'dry'],
  ['garlic', 'Garlic', 'ثوم', 'produce', 'g', 'kg', 1000, 14, 'fresh', 60, 'dry'],
  ['potato', 'Potatoes', 'بطاطس', 'produce', 'g', 'sack', 20000, 50, 'fresh', 30, 'dry'],
  ['sweet-potato', 'Sweet potatoes', 'بطاطا حلوة', 'produce', 'g', 'box', 10000, 70, 'fresh', 21, 'dry'],
  ['lettuce-romaine', 'Romaine lettuce', 'خس روماني', 'produce', 'g', 'box', 3000, 36, 'fresh', 6, 'chilled'],
  ['mixed-greens', 'Mixed salad leaves', 'أوراق سلطة مشكّلة', 'produce', 'g', 'box', 1000, 34, 'fresh', 5, 'chilled'],
  ['rocket', 'Wild rocket', 'جرجير بري', 'produce', 'g', 'box', 1000, 38, 'fresh', 5, 'chilled'],
  ['cucumber', 'Cucumbers', 'خيار', 'produce', 'g', 'box', 5000, 25, 'fresh', 10, 'chilled'],
  ['bell-pepper', 'Bell peppers', 'فلفل ألوان', 'produce', 'g', 'box', 5000, 45, 'fresh', 10, 'chilled'],
  ['red-cabbage', 'Red cabbage', 'ملفوف أحمر', 'produce', 'g', 'kg', 1000, 6, 'fresh', 21, 'chilled'],
  ['carrot', 'Carrots', 'جزر', 'produce', 'g', 'bag', 5000, 15, 'fresh', 21, 'chilled'],
  ['zucchini', 'Zucchini', 'كوسا', 'produce', 'g', 'box', 5000, 30, 'fresh', 10, 'chilled'],
  ['mushroom', 'Button mushrooms', 'فطر أبيض', 'produce', 'g', 'box', 2000, 32, 'fresh', 6, 'chilled'],
  ['avocado', 'Avocados', 'أفوكادو', 'produce', 'piece', 'box', 20, 70, 'fresh', 6, 'chilled'],
  ['lemon', 'Lemons', 'ليمون', 'produce', 'piece', 'box', 80, 45, 'fresh', 21, 'chilled'],
  ['lime', 'Limes', 'ليمون أخضر', 'produce', 'piece', 'box', 100, 50, 'fresh', 21, 'chilled'],
  ['green-beans', 'Green beans', 'فاصوليا خضراء', 'produce', 'g', 'kg', 1000, 16, 'fresh', 7, 'chilled'],
  ['eggplant', 'Eggplants', 'باذنجان', 'produce', 'g', 'kg', 1000, 8, 'fresh', 10, 'chilled'],
  ['celery', 'Celery', 'كرفس', 'produce', 'g', 'kg', 1000, 12, 'fresh', 10, 'chilled'],
  ['parsley', 'Flat-leaf parsley', 'بقدونس', 'herbs', 'g', 'bunch', 120, 2.5, 'fresh', 5, 'chilled'],
  ['mint', 'Fresh mint', 'نعناع طازج', 'herbs', 'g', 'bunch', 100, 3, 'fresh', 5, 'chilled'],
  ['basil', 'Basil', 'ريحان', 'herbs', 'g', 'bunch', 50, 4, 'fresh', 5, 'chilled'],
  ['coriander', 'Coriander', 'كزبرة', 'herbs', 'g', 'bunch', 100, 2.5, 'fresh', 5, 'chilled'],
  ['rosemary', 'Rosemary', 'إكليل الجبل', 'herbs', 'g', 'bunch', 50, 5, 'fresh', 10, 'chilled'],
  // Fruit
  ['strawberry', 'Strawberries', 'فراولة', 'fruit', 'g', 'box', 2500, 55, 'fruit', 5, 'chilled'],
  ['blueberry', 'Blueberries', 'توت أزرق', 'fruit', 'g', 'pack', 1000, 60, 'fruit', 7, 'chilled'],
  ['raspberry', 'Raspberries', 'توت العليق', 'fruit', 'g', 'pack', 1000, 75, 'fruit', 4, 'chilled'],
  ['banana', 'Bananas', 'موز', 'fruit', 'g', 'box', 12000, 60, 'fruit', 7, 'dry'],
  ['mango', 'Alphonso mangoes', 'مانجو ألفونسو', 'fruit', 'g', 'box', 5000, 85, 'fruit', 6, 'chilled'],
  ['apple', 'Green apples', 'تفاح أخضر', 'fruit', 'g', 'box', 10000, 70, 'fruit', 30, 'chilled'],
  ['passion-fruit', 'Passion fruit purée', 'هريس الباشن فروت', 'fruit', 'ml', 'bottle', 1000, 45, 'fruit', 30, 'chilled'],
  ['pomegranate', 'Pomegranate seeds', 'حبوب الرمان', 'fruit', 'g', 'pack', 1000, 35, 'fruit', 7, 'chilled'],
  // Bakery
  ['brioche-bun', 'Brioche buns', 'خبز بريوش', 'bakery', 'piece', 'pack', 24, 48, 'bakery', 5, 'dry'],
  ['potato-bun', 'Potato buns', 'خبز البطاطس', 'bakery', 'piece', 'pack', 24, 42, 'bakery', 5, 'dry'],
  ['gf-bun', 'Gluten-free buns', 'خبز خالٍ من الغلوتين', 'bakery', 'piece', 'pack', 12, 54, 'bakery', 90, 'frozen'],
  ['sourdough', 'Sourdough loaf', 'رغيف العجين المخمّر', 'bakery', 'g', 'piece', 800, 18, 'bakery', 3, 'dry'],
  ['arabic-bread', 'Arabic bread', 'خبز عربي', 'bakery', 'piece', 'pack', 6, 3.5, 'bakery', 3, 'dry'],
  ['tortilla', 'Tortilla wraps 12"', 'خبز تورتيلا 12 إنش', 'bakery', 'piece', 'pack', 12, 22, 'bakery', 30, 'dry'],
  ['brioche-loaf', 'Brioche loaf', 'رغيف بريوش', 'bakery', 'g', 'piece', 500, 16, 'bakery', 4, 'dry'],
  ['gf-pizza-base', 'Gluten-free pizza base', 'قاعدة بيتزا خالية من الغلوتين', 'bakery', 'piece', 'pack', 5, 45, 'bakery', 120, 'frozen'],
  ['ladyfingers', 'Ladyfinger biscuits', 'بسكويت الأصابع', 'bakery', 'g', 'box', 2000, 48, 'bakery', 180, 'dry'],
  ['cake-chocolate', 'Chocolate fudge cake (12 slices)', 'كعكة الشوكولاتة (12 شريحة)', 'bakery', 'piece', 'piece', 1, 132, 'bakery', 4, 'chilled'],
  ['cake-black-forest', 'Black forest cake (12 slices)', 'كعكة الغابة السوداء (12 شريحة)', 'bakery', 'piece', 'piece', 1, 126, 'bakery', 4, 'chilled'],
  ['cake-raspberry', 'Raspberry layer cake (12 slices)', 'كعكة التوت بالطبقات (12 شريحة)', 'bakery', 'piece', 'piece', 1, 128, 'bakery', 4, 'chilled'],
  ['tart-lemon', 'Lemon meringue tart (10 slices)', 'تارت الليمون بالميرينغ (10 شرائح)', 'bakery', 'piece', 'piece', 1, 98, 'bakery', 3, 'chilled'],
  // Dry goods
  ['flour', 'All-purpose flour', 'دقيق متعدد الاستخدامات', 'dryGoods', 'g', 'sack', 25000, 65, 'grain', 180, 'dry'],
  ['sugar', 'White sugar', 'سكر أبيض', 'dryGoods', 'g', 'bag', 10000, 42, 'grain', 365, 'dry'],
  ['rice-basmati', 'Basmati rice', 'أرز بسمتي', 'dryGoods', 'g', 'sack', 20000, 120, 'grain', 365, 'dry'],
  ['quinoa', 'Quinoa', 'كينوا', 'dryGoods', 'g', 'bag', 5000, 95, 'grain', 365, 'dry'],
  ['penne', 'Penne pasta', 'معكرونة بيني', 'dryGoods', 'g', 'case', 6000, 48, 'grain', 540, 'dry'],
  ['spaghetti', 'Spaghetti', 'سباغيتي', 'dryGoods', 'g', 'case', 6000, 46, 'grain', 540, 'dry'],
  ['linguine', 'Linguine', 'لينغويني', 'dryGoods', 'g', 'case', 6000, 52, 'grain', 540, 'dry'],
  ['tagliatelle', 'Egg tagliatelle', 'تالياتيلي بالبيض', 'dryGoods', 'g', 'case', 6000, 64, 'grain', 365, 'dry'],
  ['farfalle', 'Farfalle', 'فارفالي', 'dryGoods', 'g', 'case', 6000, 48, 'grain', 540, 'dry'],
  ['gf-penne', 'Gluten-free penne', 'بيني خالٍ من الغلوتين', 'dryGoods', 'g', 'case', 3000, 54, 'grain', 365, 'dry'],
  ['red-lentils', 'Red lentils', 'عدس أحمر', 'dryGoods', 'g', 'bag', 5000, 30, 'grain', 365, 'dry'],
  ['chickpeas', 'Chickpeas (dried)', 'حمص حب مجفف', 'dryGoods', 'g', 'bag', 5000, 32, 'grain', 365, 'dry'],
  ['falafel-mix', 'Falafel mix', 'خلطة الفلافل', 'dryGoods', 'g', 'bag', 5000, 60, 'grain', 180, 'dry'],
  ['oats', 'Rolled oats', 'شوفان', 'dryGoods', 'g', 'bag', 5000, 40, 'grain', 365, 'dry'],
  ['digestive-biscuits', 'Digestive biscuits', 'بسكويت دايجستف', 'dryGoods', 'g', 'box', 2400, 48, 'grain', 270, 'dry'],
  ['cookies-cream', 'Chocolate sandwich cookies', 'بسكويت شوكولاتة محشو', 'dryGoods', 'g', 'box', 1800, 45, 'grain', 270, 'dry'],
  ['biscuit-spread', 'Caramelised biscuit spread', 'كريمة البسكويت المكرمل', 'dryGoods', 'g', 'jar', 1600, 58, 'grain', 270, 'dry'],
  ['dark-chocolate', 'Dark chocolate 70%', 'شوكولاتة داكنة 70٪', 'dryGoods', 'g', 'bag', 2500, 125, 'grain', 365, 'dry'],
  ['cocoa-powder', 'Cocoa powder', 'كاكاو بودرة', 'dryGoods', 'g', 'bag', 1000, 48, 'grain', 365, 'dry'],
  ['hazelnut-spread', 'Chocolate hazelnut spread', 'كريمة البندق بالشوكولاتة', 'dryGoods', 'g', 'jar', 3000, 85, 'grain', 270, 'dry'],
  ['honey', 'Wild honey', 'عسل بري', 'dryGoods', 'g', 'jar', 1000, 60, 'grain', 720, 'dry'],
  ['walnuts', 'Walnuts', 'جوز', 'dryGoods', 'g', 'bag', 1000, 70, 'grain', 180, 'dry'],
  ['pumpkin-seeds', 'Pumpkin seeds', 'بذور اليقطين', 'dryGoods', 'g', 'bag', 1000, 36, 'grain', 180, 'dry'],
  ['panko', 'Panko breadcrumbs', 'فتات الخبز بانكو', 'dryGoods', 'g', 'bag', 1000, 22, 'grain', 270, 'dry'],
  ['corn', 'Sweet corn kernels', 'حبوب ذرة حلوة', 'dryGoods', 'g', 'tin', 2000, 18, 'grain', 720, 'dry'],
  // Oils & sauces
  ['olive-oil', 'Extra virgin olive oil', 'زيت زيتون بكر ممتاز', 'oilsSauces', 'ml', 'tin', 5000, 125, 'oils', 540, 'dry'],
  ['frying-oil', 'Sunflower frying oil', 'زيت دوار الشمس للقلي', 'oilsSauces', 'ml', 'tin', 20000, 145, 'oils', 365, 'dry'],
  ['truffle-oil', 'Truffle oil', 'زيت الترافل', 'oilsSauces', 'ml', 'bottle', 250, 85, 'oils', 365, 'dry'],
  ['tahini', 'Tahini', 'طحينة', 'oilsSauces', 'g', 'tin', 4000, 60, 'oils', 365, 'dry'],
  ['mayo', 'Mayonnaise', 'مايونيز', 'oilsSauces', 'g', 'tin', 5000, 52, 'oils', 180, 'chilled'],
  ['ketchup', 'Ketchup', 'كاتشب', 'oilsSauces', 'g', 'tin', 4500, 38, 'oils', 365, 'dry'],
  ['mustard', 'Dijon mustard', 'خردل ديجون', 'oilsSauces', 'g', 'jar', 1000, 32, 'oils', 365, 'dry'],
  ['bbq-sauce', 'Smoky BBQ sauce', 'صلصة باربكيو مدخنة', 'oilsSauces', 'ml', 'bottle', 2000, 42, 'oils', 365, 'dry'],
  ['soy-sauce', 'Soy sauce', 'صلصة الصويا', 'oilsSauces', 'ml', 'bottle', 1000, 18, 'oils', 720, 'dry'],
  ['chili-sauce', 'Chili sauce', 'صلصة حارة', 'oilsSauces', 'ml', 'bottle', 1000, 24, 'oils', 365, 'dry'],
  ['gochujang', 'Gochujang paste', 'معجون غوتشوجانغ', 'oilsSauces', 'g', 'jar', 1000, 42, 'oils', 365, 'dry'],
  ['balsamic', 'Balsamic vinegar', 'خل بلسمي', 'oilsSauces', 'ml', 'bottle', 1000, 38, 'oils', 720, 'dry'],
  ['tomato-passata', 'Tomato passata', 'صلصة طماطم مصفّاة', 'oilsSauces', 'g', 'tin', 3000, 22, 'oils', 540, 'dry'],
  ['jalapeno', 'Jalapeños, sliced', 'هالبينو شرائح', 'oilsSauces', 'g', 'jar', 3000, 36, 'oils', 365, 'dry'],
  ['olives', 'Kalamata olives', 'زيتون كالاماتا', 'oilsSauces', 'g', 'jar', 2000, 48, 'oils', 365, 'dry'],
  ['pickles', 'Pickled cucumbers', 'مخلل خيار', 'oilsSauces', 'g', 'jar', 2000, 20, 'oils', 365, 'dry'],
  ['maple-syrup', 'Maple syrup', 'شراب القيقب', 'oilsSauces', 'ml', 'bottle', 1000, 75, 'oils', 540, 'dry'],
  // Spices
  ['salt', 'Sea salt', 'ملح بحري', 'spices', 'g', 'bag', 5000, 15, 'spice', 1095, 'dry'],
  ['black-pepper', 'Black pepper, ground', 'فلفل أسود مطحون', 'spices', 'g', 'bag', 1000, 45, 'spice', 540, 'dry'],
  ['cumin', 'Ground cumin', 'كمون مطحون', 'spices', 'g', 'bag', 1000, 35, 'spice', 540, 'dry'],
  ['paprika', 'Smoked paprika', 'بابريكا مدخنة', 'spices', 'g', 'bag', 1000, 55, 'spice', 540, 'dry'],
  ['chili-flakes', 'Chili flakes', 'رقائق الفلفل الحار', 'spices', 'g', 'bag', 500, 18, 'spice', 540, 'dry'],
  ['shawarma-spice', 'Shawarma spice mix', 'بهارات الشاورما', 'spices', 'g', 'bag', 1000, 48, 'spice', 365, 'dry'],
  ['tandoori-masala', 'Tandoori masala', 'بهارات التندوري', 'spices', 'g', 'bag', 1000, 45, 'spice', 365, 'dry'],
  ['saffron', 'Saffron threads', 'خيوط الزعفران', 'spices', 'g', 'jar', 10, 120, 'spice', 720, 'dry'],
  ['vanilla-extract', 'Vanilla extract', 'خلاصة الفانيليا', 'spices', 'ml', 'bottle', 500, 85, 'spice', 720, 'dry'],
  ['sesame-seeds', 'Sesame seeds', 'سمسم', 'spices', 'g', 'bag', 1000, 18, 'spice', 365, 'dry'],
  // Beverages
  ['coffee-beans', 'Espresso beans', 'حبوب الإسبريسو', 'beverages', 'g', 'bag', 1000, 95, 'coffee', 90, 'dry'],
  ['black-tea', 'Black tea leaves', 'أوراق الشاي الأسود', 'beverages', 'g', 'pack', 1000, 60, 'coffee', 365, 'dry'],
  ['soda-water', 'Soda water 1 l', 'مياه صودا 1 لتر', 'beverages', 'ml', 'carton', 12000, 36, 'bev', 365, 'dry'],
  ['still-water', 'Still water 500 ml', 'مياه 500 مل', 'beverages', 'piece', 'carton', 24, 18, 'bev', 365, 'dry'],
  ['soft-drink', 'Soft drink can 330 ml', 'مشروب غازي علبة 330 مل', 'beverages', 'piece', 'carton', 24, 42, 'bev', 270, 'dry'],
  ['coconut-water', 'Coconut water', 'ماء جوز الهند', 'beverages', 'ml', 'case', 12000, 120, 'bev', 270, 'dry'],
  ['vanilla-syrup', 'Vanilla syrup', 'شراب الفانيليا', 'beverages', 'ml', 'bottle', 1000, 45, 'coffee', 540, 'dry'],
  ['caramel-syrup', 'Caramel syrup', 'شراب الكراميل', 'beverages', 'ml', 'bottle', 1000, 45, 'coffee', 540, 'dry'],
  ['hazelnut-syrup', 'Hazelnut syrup', 'شراب البندق', 'beverages', 'ml', 'bottle', 1000, 45, 'coffee', 540, 'dry'],
  ['elderflower', 'Elderflower cordial', 'شراب زهرة البلسان', 'beverages', 'ml', 'bottle', 500, 38, 'bev', 540, 'dry'],
  // Frozen
  ['fries', 'Skinny fries (frozen)', 'بطاطس رفيعة مجمدة', 'frozen', 'g', 'carton', 10000, 85, 'frozen', 365, 'frozen'],
  ['sweet-potato-fries', 'Sweet potato fries (frozen)', 'بطاطا حلوة مقلية مجمدة', 'frozen', 'g', 'carton', 10000, 140, 'frozen', 365, 'frozen'],
  ['ice-cream-vanilla', 'Vanilla ice cream', 'آيس كريم فانيليا', 'frozen', 'g', 'box', 4500, 95, 'frozen', 270, 'frozen'],
  ['ice-cream-pistachio', 'Pistachio ice cream', 'آيس كريم فستق', 'frozen', 'g', 'box', 4500, 125, 'frozen', 270, 'frozen'],
  ['ice-cream-caramel', 'Salted caramel ice cream', 'آيس كريم كراميل مملح', 'frozen', 'g', 'box', 4500, 115, 'frozen', 270, 'frozen'],
  ['edamame', 'Edamame (frozen)', 'إدامامي مجمد', 'frozen', 'g', 'bag', 1000, 28, 'frozen', 365, 'frozen'],
  ['ice', 'Ice cubes', 'مكعبات ثلج', 'frozen', 'g', 'bag', 5000, 8, 'frozen', 365, 'frozen'],
  // Packaging
  ['burger-box', 'Burger box', 'علبة برجر', 'packaging', 'piece', 'carton', 300, 165, 'bev', 1095, 'dry'],
  ['cup-hot', 'Hot cup 12 oz', 'كوب حار 12 أونصة', 'packaging', 'piece', 'carton', 500, 150, 'bev', 1095, 'dry'],
  ['cup-cold', 'Cold cup 16 oz', 'كوب بارد 16 أونصة', 'packaging', 'piece', 'carton', 500, 135, 'bev', 1095, 'dry'],
  ['takeaway-box', 'Takeaway box (kraft)', 'علبة طعام كرافت', 'packaging', 'piece', 'carton', 250, 180, 'bev', 1095, 'dry'],
  ['straws', 'Paper straws', 'مصاصات ورقية', 'packaging', 'piece', 'box', 1000, 45, 'bev', 1095, 'dry'],
]

/* ─── Recipes ───────────────────────────────────────────────────────────── */

/** [ref, qty, unit?, wastage %?] — a ref starting with "@" is a sub-recipe */
export type LineDef = [string, number, MeasureUnit?, number?]

export interface PrepDef {
  id: string
  en: string
  ar: string
  yield: number
  unit: StockUnit
  hours: number
  lines: LineDef[]
  steps: string[]
}

// prettier-ignore
export const PREP_DEFS: PrepDef[] = [
  { id: 'burger-sauce', en: 'House burger sauce', ar: 'صلصة البرجر الخاصة', yield: 1000, unit: 'g', hours: 96, lines: [['mayo', 600], ['ketchup', 250], ['mustard', 50], ['pickles', 100]], steps: ['Finely chop the pickles.', 'Whisk everything together and chill.'] },
  { id: 'garlic-toum', en: 'Garlic toum', ar: 'الثومية', yield: 750, unit: 'g', hours: 120, lines: [['garlic', 150, 'g', 10], ['frying-oil', 600, 'ml'], ['lemon', 2], ['salt', 10]], steps: ['Blend garlic, salt and lemon juice.', 'Stream in the oil slowly until thick and white.'] },
  { id: 'hummus', en: 'Hummus', ar: 'حمص بالطحينة', yield: 1300, unit: 'g', hours: 72, lines: [['chickpeas', 500], ['tahini', 200], ['lemon', 3], ['garlic', 20], ['olive-oil', 50, 'ml'], ['salt', 10]], steps: ['Soak chickpeas overnight and cook until very soft.', 'Blend with tahini, lemon, garlic and salt until smooth.'] },
  { id: 'moutabal', en: 'Moutabal', ar: 'متبّل', yield: 1000, unit: 'g', hours: 48, lines: [['eggplant', 1500, 'g', 40], ['tahini', 150], ['garlic', 15], ['lemon', 2], ['salt', 8]], steps: ['Char the eggplants, peel and drain.', 'Mash with tahini, garlic, lemon and salt.'] },
  { id: 'caesar-dressing', en: 'Caesar dressing', ar: 'صلصة السيزر', yield: 650, unit: 'g', hours: 72, lines: [['mayo', 500], ['parmesan', 100], ['garlic', 20], ['lemon', 2], ['mustard', 30], ['black-pepper', 5]], steps: ['Blend all ingredients.', 'Season and chill.'] },
  { id: 'vinaigrette', en: 'House vinaigrette', ar: 'صلصة الخل الخاصة', yield: 800, unit: 'ml', hours: 168, lines: [['olive-oil', 600, 'ml'], ['balsamic', 120, 'ml'], ['mustard', 40], ['honey', 40], ['salt', 6]], steps: ['Whisk mustard, honey and vinegar.', 'Emulsify with the oil.'] },
  { id: 'lemon-tahini', en: 'Lemon tahini', ar: 'طحينة بالليمون', yield: 700, unit: 'g', hours: 72, lines: [['tahini', 400], ['lemon', 6], ['garlic', 15], ['salt', 8]], steps: ['Whisk tahini with lemon juice and garlic.', 'Loosen with cold water to a pourable sauce.'] },
  { id: 'pesto', en: 'Basil pesto', ar: 'صلصة البيستو بالريحان', yield: 800, unit: 'g', hours: 72, lines: [['basil', 300], ['olive-oil', 300, 'ml'], ['parmesan', 150], ['garlic', 30], ['walnuts', 100]], steps: ['Toast the walnuts.', 'Blend everything briefly to keep it green.'] },
  { id: 'tomato-sauce', en: 'Tomato & basil sauce', ar: 'صلصة الطماطم والريحان', yield: 3200, unit: 'g', hours: 72, lines: [['tomato-passata', 3000], ['olive-oil', 100, 'ml'], ['garlic', 50], ['onion', 300, 'g', 10], ['basil', 30], ['salt', 20]], steps: ['Sweat onion and garlic in olive oil.', 'Add passata, simmer 30 minutes, finish with basil.'] },
  { id: 'alfredo-sauce', en: 'Alfredo sauce', ar: 'صلصة الألفريدو', yield: 1200, unit: 'ml', hours: 48, lines: [['cream', 1000, 'ml'], ['butter', 100], ['parmesan', 200], ['garlic', 20]], steps: ['Melt butter with garlic, add cream and reduce.', 'Whisk in the parmesan off the heat.'] },
  { id: 'pizza-dough', en: 'Pizza dough', ar: 'عجينة البيتزا', yield: 1650, unit: 'g', hours: 48, lines: [['flour', 1000], ['olive-oil', 50, 'ml'], ['salt', 20], ['sugar', 10]], steps: ['Mix flour, water, salt and sugar; knead 10 minutes.', 'Add oil, rest 24 hours in the fridge, portion 250 g balls.'] },
  { id: 'buffalo-sauce', en: 'Buffalo sauce', ar: 'صلصة البافلو', yield: 900, unit: 'ml', hours: 168, lines: [['chili-sauce', 600, 'ml'], ['butter', 300], ['garlic', 10]], steps: ['Melt butter and whisk into the hot sauce.'] },
  { id: 'honey-garlic', en: 'Honey garlic glaze', ar: 'صوص العسل والثوم', yield: 650, unit: 'g', hours: 168, lines: [['honey', 400], ['soy-sauce', 200, 'ml'], ['garlic', 60], ['sugar', 100]], steps: ['Simmer everything until syrupy.'] },
  { id: 'shawarma-chicken', en: 'Marinated shawarma chicken', ar: 'دجاج شاورما متبّل', yield: 5200, unit: 'g', hours: 48, lines: [['chicken-thigh', 5000], ['greek-yogurt', 500], ['shawarma-spice', 120], ['garlic', 60], ['lemon', 5], ['olive-oil', 150, 'ml']], steps: ['Slice the thighs.', 'Marinate at least 12 hours.'] },
  { id: 'tawook-chicken', en: 'Marinated tawook chicken', ar: 'دجاج طاووق متبّل', yield: 5300, unit: 'g', hours: 48, lines: [['chicken-breast', 5000], ['greek-yogurt', 400], ['paprika', 40], ['garlic', 60], ['lemon', 6], ['olive-oil', 120, 'ml']], steps: ['Cube the breast.', 'Marinate at least 6 hours, skewer to order.'] },
  { id: 'simple-syrup', en: 'Simple syrup', ar: 'شراب السكر', yield: 1500, unit: 'ml', hours: 336, lines: [['sugar', 1000]], steps: ['Dissolve sugar in equal weight of hot water and cool.'] },
  { id: 'peppercorn-sauce', en: 'Peppercorn sauce', ar: 'صلصة الفلفل الأسود', yield: 1100, unit: 'ml', hours: 72, lines: [['cream', 1000, 'ml'], ['black-pepper', 30], ['butter', 100], ['onion', 200, 'g', 10]], steps: ['Sweat finely cut onion in butter, add pepper.', 'Add cream and reduce by a third.'] },
  { id: 'chimichurri', en: 'Chimichurri', ar: 'تشيميتشوري', yield: 800, unit: 'g', hours: 72, lines: [['parsley', 300], ['coriander', 100], ['garlic', 40], ['olive-oil', 400, 'ml'], ['chili-flakes', 10], ['salt', 10]], steps: ['Chop herbs and garlic by hand.', 'Mix with oil, chili and salt.'] },
  { id: 'granola', en: 'House granola', ar: 'الجرانولا المنزلية', yield: 1800, unit: 'g', hours: 336, lines: [['oats', 1000], ['honey', 300], ['walnuts', 300], ['pumpkin-seeds', 200], ['olive-oil', 100, 'ml']], steps: ['Toss everything together.', 'Bake at 160 °C for 25 minutes, stirring twice.'] },
  { id: 'brownie', en: 'Fudge brownie tray', ar: 'صينية البراونيز', yield: 2800, unit: 'g', hours: 96, lines: [['dark-chocolate', 600], ['butter', 500], ['sugar', 800], ['eggs', 12], ['flour', 300], ['cocoa-powder', 100]], steps: ['Melt chocolate with butter.', 'Whisk eggs and sugar, fold everything, bake 25 minutes at 175 °C.'] },
  { id: 'cheesecake', en: 'Baked cheesecake', ar: 'تشيز كيك مخبوز', yield: 3800, unit: 'g', hours: 96, lines: [['cream-cheese', 2000], ['sugar', 500], ['eggs', 8], ['whipping-cream', 400, 'ml'], ['vanilla-extract', 10, 'ml'], ['digestive-biscuits', 500], ['butter', 200]], steps: ['Press the biscuit base.', 'Beat the filling, bake in a water bath 60 minutes at 150 °C.'] },
]

/** Recipe of each menu item, per portion of its smallest size. */
// prettier-ignore
export const RECIPE_DEFS: Record<string, LineDef[]> = {
  'avocado-egg-toast': [['sourdough', 120], ['avocado', 1], ['chili-flakes', 1], ['mixed-greens', 10], ['olive-oil', 10, 'ml'], ['lemon', 0.25], ['salt', 2]],
  'sunny-breakfast-plate': [['tomato', 120, 'g', 5], ['mushroom', 80, 'g', 10], ['beef-bacon', 60], ['sourdough', 100], ['butter', 15], ['salt', 2], ['black-pepper', 1]],
  'brioche-french-toast': [['brioche-loaf', 150], ['eggs', 2], ['milk-full', 80, 'ml'], ['banana', 100, 'g', 30], ['strawberry', 40, 'g', 10], ['blueberry', 20], ['maple-syrup', 30, 'ml'], ['butter', 15], ['sugar', 15]],
  'buttermilk-pancakes': [['flour', 150], ['eggs', 1], ['milk-full', 180, 'ml'], ['butter', 25], ['sugar', 20], ['whipping-cream', 20, 'ml']],
  'berry-yogurt-parfait': [['greek-yogurt', 200], ['@granola', 60], ['strawberry', 60, 'g', 10], ['honey', 20]],
  'mezze-platter': [['@hummus', 150], ['@moutabal', 120], ['falafel-mix', 120], ['frying-oil', 30, 'ml'], ['halloumi', 120], ['arabic-bread', 2], ['olive-oil', 15, 'ml'], ['parsley', 10], ['pomegranate', 15]],
  'lentil-soup': [['red-lentils', 90], ['onion', 40, 'g', 10], ['carrot', 30, 'g', 10], ['cumin', 2], ['olive-oil', 10, 'ml'], ['lemon', 0.25], ['butter', 5], ['salt', 3], ['arabic-bread', 0.5]],
  'chicken-tenders': [['chicken-breast', 200, 'g', 5], ['flour', 30], ['eggs', 0.5], ['panko', 50], ['frying-oil', 40, 'ml'], ['salt', 2]],
  'spicy-wings': [['chicken-wings', 360, 'g', 5], ['frying-oil', 40, 'ml'], ['celery', 50, 'g', 10], ['cream-cheese', 30], ['salt', 2]],
  'truffle-fries': [['fries', 200], ['frying-oil', 25, 'ml'], ['truffle-oil', 5, 'ml'], ['parmesan', 15], ['parsley', 3], ['salt', 2]],
  'loaded-fries': [['fries', 220], ['frying-oil', 25, 'ml'], ['cheddar', 60], ['jalapeno', 25], ['beef-bacon', 30], ['salt', 2]],
  'rainbow-buddha-bowl': [['avocado', 0.5], ['sweet-potato', 150, 'g', 15], ['chickpeas', 60], ['red-cabbage', 40, 'g', 10], ['cherry-tomato', 60], ['@lemon-tahini', 40], ['quinoa', 50]],
  'caesar-salad': [['lettuce-romaine', 150, 'g', 15], ['parmesan', 20], ['@caesar-dressing', 50], ['sourdough', 40], ['olive-oil', 5, 'ml']],
  'grilled-chicken-bowl': [['chicken-breast', 150, 'g', 5], ['quinoa', 60], ['eggs', 1], ['corn', 40], ['cucumber', 60], ['mixed-greens', 40], ['olive-oil', 5, 'ml']],
  'goat-cheese-rocket': [['goat-cheese', 80], ['rocket', 60, 'g', 5], ['cherry-tomato', 60], ['walnuts', 25], ['honey', 10], ['balsamic', 15, 'ml']],
  'garden-crunch': [['mixed-greens', 80], ['carrot', 40, 'g', 10], ['avocado', 0.5], ['pumpkin-seeds', 15], ['cucumber', 40], ['@vinaigrette', 30, 'ml'], ['lemon', 0.25]],
  'quinoa-power-plate': [['quinoa', 80], ['green-beans', 100, 'g', 10], ['cherry-tomato', 60], ['pumpkin-seeds', 15], ['olive-oil', 10, 'ml'], ['parsley', 5], ['lemon', 0.25]],
  'mason-jar-salad': [['red-lentils', 50], ['bell-pepper', 60, 'g', 15], ['feta', 40], ['cucumber', 50], ['mixed-greens', 40], ['@vinaigrette', 25, 'ml']],
  'asian-sesame-slaw': [['red-cabbage', 120, 'g', 10], ['carrot', 60, 'g', 10], ['edamame', 50], ['sesame-seeds', 5], ['soy-sauce', 15, 'ml'], ['garlic', 3], ['coriander', 5]],
  'ribeye-steak': [['beef-ribeye', 330, 'g', 10], ['butter', 20], ['rosemary', 3], ['salt', 3], ['black-pepper', 2]],
  'steak-frites': [['beef-flank', 250, 'g', 8], ['fries', 200], ['frying-oil', 25, 'ml'], ['butter', 20], ['parsley', 3], ['salt', 3]],
  'grilled-salmon': [['salmon-fillet', 200, 'g', 8], ['butter', 15], ['lemon', 0.5], ['rice-basmati', 60], ['zucchini', 60], ['salt', 2]],
  'seared-hammour': [['hammour-fillet', 200, 'g', 10], ['saffron', 0.1], ['cream', 40, 'ml'], ['mixed-greens', 30], ['pomegranate', 15], ['salt', 2]],
  'lemon-herb-chicken': [['chicken-half', 1], ['lemon', 0.5], ['garlic', 10], ['rosemary', 2], ['olive-oil', 15, 'ml'], ['salt', 3]],
  'shish-tawook': [['@tawook-chicken', 250], ['arabic-bread', 1], ['pickles', 30], ['@garlic-toum', 30]],
  'mixed-grill-platter': [['@tawook-chicken', 300], ['beef-mince', 250], ['lamb-rack', 250, 'g', 12], ['chicken-wings', 200], ['rice-basmati', 150], ['arabic-bread', 2], ['tomato', 100], ['onion', 60, 'g', 10], ['@garlic-toum', 60], ['@hummus', 120]],
  'smoked-beef-ribs': [['beef-ribs', 500, 'g', 20], ['bbq-sauce', 80, 'ml'], ['paprika', 5], ['sugar', 15], ['salt', 4]],
  'paneer-tikka': [['paneer', 200], ['greek-yogurt', 50], ['tandoori-masala', 8], ['bell-pepper', 80, 'g', 15], ['onion', 60, 'g', 10], ['lemon', 0.25], ['rice-basmati', 80]],
  'chefs-signature-lamb': [['lamb-rack', 350, 'g', 12], ['garlic', 10], ['rosemary', 3], ['olive-oil', 15, 'ml'], ['potato', 200, 'g', 15], ['butter', 20], ['cream', 30, 'ml']],
  'smash-burger': [['beef-mince', 150], ['cheddar', 25], ['@burger-sauce', 30], ['lettuce-romaine', 20], ['tomato', 30], ['onion', 15], ['pickles', 15], ['burger-box', 1]],
  'double-cheese-burger': [['beef-mince', 300], ['cheddar', 50], ['@burger-sauce', 30], ['pickles', 15], ['onion', 20], ['burger-box', 1]],
  'tower-burger': [['beef-mince', 450], ['cheddar', 75], ['beef-bacon', 40], ['@burger-sauce', 40], ['onion', 30], ['lettuce-romaine', 20], ['tomato', 30], ['burger-box', 1]],
  'truffle-mushroom-burger': [['beef-mince', 180], ['mushroom', 80, 'g', 10], ['truffle-oil', 5, 'ml'], ['mozzarella', 30], ['@burger-sauce', 20], ['rocket', 15], ['burger-box', 1]],
  'beef-bacon-burger': [['beef-mince', 180], ['beef-bacon', 50], ['cheddar', 25], ['bbq-sauce', 20, 'ml'], ['onion', 30], ['burger-box', 1]],
  'burger-meal': [['beef-mince', 150], ['cheddar', 25], ['@burger-sauce', 30], ['lettuce-romaine', 20], ['tomato', 30], ['pickles', 15], ['burger-box', 1]],
  'shawarma-wrap': [['@shawarma-chicken', 180], ['tortilla', 1], ['@garlic-toum', 30], ['pickles', 25], ['fries', 40], ['frying-oil', 10, 'ml'], ['takeaway-box', 1]],
  'halloumi-wrap': [['halloumi', 100], ['tortilla', 1], ['tomato', 40], ['cucumber', 40], ['mint', 3], ['olive-oil', 5, 'ml'], ['@pesto', 10], ['takeaway-box', 1]],
  'penne-arrabbiata': [['@tomato-sauce', 180], ['chili-flakes', 2], ['garlic', 5], ['olive-oil', 10, 'ml'], ['basil', 3], ['parmesan', 10]],
  'spaghetti-carbonara': [['spaghetti', 120], ['eggs', 2], ['parmesan', 30], ['beef-bacon', 50], ['cream', 40, 'ml'], ['black-pepper', 2]],
  'prawn-linguine': [['linguine', 120], ['shrimp', 120], ['garlic', 8], ['chili-flakes', 1], ['cherry-tomato', 60], ['olive-oil', 15, 'ml'], ['parsley', 3], ['butter', 10]],
  'mushroom-tagliatelle': [['tagliatelle', 130], ['mushroom', 120, 'g', 10], ['cream', 80, 'ml'], ['parmesan', 20], ['garlic', 5], ['truffle-oil', 3, 'ml']],
  'penne-alfredo': [['@alfredo-sauce', 150, 'ml'], ['chicken-breast', 100], ['parmesan', 10]],
  'pesto-farfalle': [['farfalle', 120], ['@pesto', 60], ['cherry-tomato', 50], ['parmesan', 15]],
  'veggie-pizza': [['@tomato-sauce', 90], ['mozzarella', 120], ['bell-pepper', 60, 'g', 15], ['mushroom', 40, 'g', 10], ['olives', 20], ['onion', 30, 'g', 10], ['basil', 2]],
  'ny-cheesecake': [['@cheesecake', 280], ['strawberry', 20]],
  'blueberry-cheesecake': [['@cheesecake', 280], ['blueberry', 40], ['sugar', 10]],
  tiramisu: [['mascarpone', 100], ['whipping-cream', 60, 'ml'], ['eggs', 1], ['sugar', 25], ['coffee-beans', 8], ['cocoa-powder', 3], ['ladyfingers', 50]],
  'fudge-brownie': [['@brownie', 130]],
  'chocolate-fudge-cake': [['cake-chocolate', 0.0834], ['whipping-cream', 20, 'ml']],
  'black-forest-cake': [['cake-black-forest', 0.0834]],
  'raspberry-layer-cake': [['cake-raspberry', 0.0834], ['raspberry', 15]],
  'lemon-meringue-tart': [['tart-lemon', 0.1]],
  'caramel-sundae': [['ice-cream-vanilla', 150], ['caramel-syrup', 30, 'ml'], ['whipping-cream', 30, 'ml'], ['walnuts', 10]],
  'iced-latte': [['coffee-beans', 18], ['ice', 150], ['cup-cold', 1], ['straws', 1]],
  'flat-white': [['coffee-beans', 18], ['cup-hot', 1]],
  cappuccino: [['coffee-beans', 18], ['cup-hot', 1]],
  'strawberry-cooler': [['strawberry', 120, 'g', 10], ['lime', 0.5], ['mint', 3], ['soda-water', 200, 'ml'], ['ice', 100], ['cup-cold', 1], ['straws', 1]],
  'mango-juice': [['mango', 250, 'g', 35], ['ice', 80], ['cup-cold', 1], ['straws', 1]],
  'virgin-mojito': [['lime', 1], ['mint', 6], ['soda-water', 250, 'ml'], ['@simple-syrup', 25, 'ml'], ['ice', 150], ['cup-cold', 1], ['straws', 1]],
  'iced-lemon-tea': [['black-tea', 5], ['lemon', 0.5], ['@simple-syrup', 20, 'ml'], ['ice', 150], ['cup-cold', 1], ['straws', 1]],
  'berry-smoothie': [['strawberry', 80, 'g', 10], ['blueberry', 40], ['banana', 80, 'g', 30], ['greek-yogurt', 80], ['ice', 80], ['cup-cold', 1], ['straws', 1]],
  'smoothie-trio': [['coconut-water', 150, 'ml'], ['ice', 100], ['cup-cold', 1], ['straws', 1]],
  'oreo-freakshake': [['ice-cream-vanilla', 200], ['milk-full', 150, 'ml'], ['cookies-cream', 40], ['whipping-cream', 40, 'ml'], ['dark-chocolate', 15], ['cup-cold', 1], ['straws', 1]],
  'signature-mocktail': [['passion-fruit', 60, 'ml'], ['lime', 0.5], ['elderflower', 25, 'ml'], ['soda-water', 150, 'ml'], ['ice', 120]],
}

/** Size multipliers vs the smallest size: `${itemId}:${sizeId}` first, then `${sizeId}`. */
export const SIZE_SCALE: Record<string, number> = {
  'buttermilk-pancakes:tall': 1.65,
  'mezze-platter:for-4': 1.9,
  'spicy-wings:12pc': 2,
  'truffle-fries:large': 1.4,
  'smash-burger:double': 1.7,
  'veggie-pizza:large': 1.45,
  'iced-latte:large': 1.6,
  'flat-white:large': 1.6,
  'cappuccino:large': 1.6,
  medium: 1.3,
  large: 1.35,
}

/* ─── Modifier library ──────────────────────────────────────────────────── */

/** Library ids for groups whose short id repeats across items: `${groupId}:${firstOptionId}` */
export const GROUP_LIBRARY_IDS: Record<string, string> = {
  'extras:cheddar': 'burger-extras',
  'extras:parmesan': 'pasta-extras',
  'extras:avocado': 'breakfast-extras',
  'extras:shot': 'coffee-extras',
  'sauce:peppercorn': 'steak-sauce',
  'sauce:buffalo': 'wing-sauce',
  'flavour:mango-passion': 'smoothie-flavour',
  'flavour:classic': 'mojito-flavour',
}

/** Stock consumed by a modifier option: `${libraryId}:${optionId}` → lines */
// prettier-ignore
export const OPTION_LINES: Record<string, LineDef[]> = {
  'bread:brioche': [['brioche-bun', 1]],
  'bread:potato': [['potato-bun', 1]],
  'bread:gluten-free': [['gf-bun', 1]],
  'bread:lettuce': [['lettuce-romaine', 60, 'g', 15]],
  'burger-extras:cheddar': [['cheddar', 20]],
  'burger-extras:beef-bacon': [['beef-bacon', 30]],
  'burger-extras:egg': [['eggs', 1]],
  'burger-extras:onions': [['onion', 40, 'g', 10], ['olive-oil', 5, 'ml']],
  'burger-extras:jalapenos': [['jalapeno', 15]],
  'burger-extras:avocado': [['avocado', 0.5]],
  'steak-sauce:peppercorn': [['@peppercorn-sauce', 60, 'ml']],
  'steak-sauce:mushroom': [['mushroom', 50, 'g', 10], ['cream', 50, 'ml']],
  'steak-sauce:chimichurri': [['@chimichurri', 40]],
  'steak-sauce:bearnaise': [['butter', 40], ['eggs', 1]],
  'side:fries': [['fries', 150], ['frying-oil', 15, 'ml']],
  'side:sweet-potato': [['sweet-potato-fries', 150], ['frying-oil', 15, 'ml']],
  'side:mash': [['potato', 180, 'g', 15], ['butter', 20], ['cream', 30, 'ml']],
  'side:salad': [['mixed-greens', 80], ['@vinaigrette', 15, 'ml']],
  'side:veg': [['zucchini', 80, 'g', 10], ['bell-pepper', 60, 'g', 15]],
  'protein:chicken': [['chicken-breast', 120, 'g', 5]],
  'protein:shrimp': [['shrimp', 100]],
  'protein:halloumi': [['halloumi', 80]],
  'protein:salmon': [['salmon-fillet', 120, 'g', 8]],
  'dressing:vinaigrette': [['@vinaigrette', 40, 'ml']],
  'dressing:lemon-tahini': [['@lemon-tahini', 40]],
  'dressing:balsamic': [['balsamic', 30, 'ml'], ['olive-oil', 10, 'ml']],
  'dressing:on-side': [['@vinaigrette', 40, 'ml']],
  'pasta:penne': [['penne', 120]],
  'pasta:spaghetti': [['spaghetti', 120]],
  'pasta:gf-penne': [['gf-penne', 120]],
  'pasta-extras:parmesan': [['parmesan', 15]],
  'pasta-extras:chicken': [['chicken-breast', 120, 'g', 5]],
  'pasta-extras:mushrooms': [['mushroom', 50, 'g', 10]],
  'pasta-extras:chili': [['chili-flakes', 2]],
  'crust:classic': [['@pizza-dough', 250]],
  'crust:thin': [['@pizza-dough', 200]],
  'crust:gluten-free': [['gf-pizza-base', 1]],
  'toppings:mozzarella': [['mozzarella', 40]],
  'toppings:olives': [['olives', 25]],
  'toppings:mushrooms': [['mushroom', 30, 'g', 10]],
  'toppings:jalapenos': [['jalapeno', 15]],
  'toppings:chicken': [['chicken-breast', 60, 'g', 5]],
  'wing-sauce:buffalo': [['@buffalo-sauce', 40, 'ml']],
  'wing-sauce:honey-garlic': [['@honey-garlic', 40]],
  'wing-sauce:bbq': [['bbq-sauce', 40, 'ml']],
  'wing-sauce:gochujang': [['gochujang', 30], ['honey', 10]],
  'dip:honey-mustard': [['honey', 15], ['mustard', 15]],
  'dip:garlic-mayo': [['mayo', 30], ['garlic', 3]],
  'dip:bbq': [['bbq-sauce', 30, 'ml']],
  'dip:sweet-chili': [['chili-sauce', 20, 'ml'], ['sugar', 10]],
  'dips:toum': [['@garlic-toum', 40]],
  'dips:hummus': [['@hummus', 60]],
  'dips:tahini': [['tahini', 30]],
  'dips:chili': [['chili-sauce', 20, 'ml']],
  'eggs:sunny': [['eggs', 2], ['butter', 5]],
  'eggs:scrambled': [['eggs', 2], ['butter', 10], ['milk-full', 20, 'ml']],
  'eggs:poached': [['eggs', 2]],
  'eggs:egg-white': [['eggs', 3]],
  'breakfast-extras:avocado': [['avocado', 0.5]],
  'breakfast-extras:halloumi': [['halloumi', 60]],
  'breakfast-extras:beef-bacon': [['beef-bacon', 40]],
  'breakfast-extras:mushrooms': [['mushroom', 60, 'g', 10]],
  'breakfast-extras:egg': [['eggs', 1]],
  'topping:maple': [['maple-syrup', 40, 'ml']],
  'topping:nutella': [['hazelnut-spread', 40]],
  'topping:berries': [['strawberry', 50, 'g', 10], ['blueberry', 20], ['whipping-cream', 30, 'ml']],
  'topping:lotus': [['biscuit-spread', 30], ['cookies-cream', 10]],
  'scoop:vanilla': [['ice-cream-vanilla', 70]],
  'scoop:pistachio': [['ice-cream-pistachio', 70]],
  'scoop:salted-caramel': [['ice-cream-caramel', 70]],
  'milk:full': [['milk-full', 180, 'ml']],
  'milk:skimmed': [['milk-skimmed', 180, 'ml']],
  'milk:oat': [['oat-milk', 180, 'ml']],
  'milk:almond': [['almond-milk', 180, 'ml']],
  'coffee-extras:shot': [['coffee-beans', 9]],
  'coffee-extras:vanilla': [['vanilla-syrup', 15, 'ml']],
  'coffee-extras:caramel': [['caramel-syrup', 15, 'ml']],
  'coffee-extras:hazelnut': [['hazelnut-syrup', 15, 'ml']],
  'sweetness:less': [['@simple-syrup', 10, 'ml']],
  'sweetness:regular': [['@simple-syrup', 20, 'ml']],
  'smoothie-flavour:mango-passion': [['mango', 120, 'g', 35], ['passion-fruit', 30, 'ml']],
  'smoothie-flavour:berry': [['strawberry', 80, 'g', 10], ['blueberry', 60]],
  'smoothie-flavour:green': [['mixed-greens', 30], ['apple', 120, 'g', 15], ['mint', 3]],
  'smoothie-flavour:strawberry-banana': [['strawberry', 80, 'g', 10], ['banana', 100, 'g', 30]],
  'mojito-flavour:passion-fruit': [['passion-fruit', 30, 'ml']],
  'mojito-flavour:strawberry': [['strawberry', 40, 'g', 10]],
  'combo-side:fries': [['fries', 150], ['frying-oil', 15, 'ml']],
  'combo-side:truffle-fries': [['fries', 150], ['frying-oil', 15, 'ml'], ['truffle-oil', 4, 'ml'], ['parmesan', 10]],
  'combo-side:salad': [['mixed-greens', 60], ['@vinaigrette', 15, 'ml']],
  'combo-drink:lemon-tea': [['black-tea', 5], ['lemon', 0.5], ['@simple-syrup', 20, 'ml'], ['ice', 150], ['cup-cold', 1]],
  'combo-drink:mojito': [['lime', 1], ['mint', 6], ['soda-water', 250, 'ml'], ['@simple-syrup', 25, 'ml'], ['ice', 150], ['cup-cold', 1]],
  'combo-drink:soft-drink': [['soft-drink', 1]],
  'combo-drink:water': [['still-water', 1]],
}

/** Seeded combo deals: [itemId, sizeId, qty] */
export const COMBO_DEFS: {
  id: string
  en: string
  ar: string
  price: number
  components: [string, string | null, number][]
}[] = [
  {
    id: 'deal_family',
    en: 'Family feast',
    ar: 'وليمة العائلة',
    price: 249,
    components: [
      ['mixed-grill-platter', null, 1],
      ['mezze-platter', 'for-4', 1],
      ['virgin-mojito', 'large', 2],
    ],
  },
  {
    id: 'deal_lunch',
    en: 'Business lunch',
    ar: 'غداء العمل',
    price: 59,
    components: [
      ['lentil-soup', null, 1],
      ['shish-tawook', null, 1],
      ['iced-lemon-tea', 'regular', 1],
    ],
  },
  {
    id: 'deal_coffee',
    en: 'Coffee & cake',
    ar: 'قهوة وكعكة',
    price: 42,
    components: [
      ['cappuccino', 'medium', 1],
      ['chocolate-fudge-cake', null, 1],
    ],
  },
]
