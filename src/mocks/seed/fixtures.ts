import type { RoleColor, SystemRoleKey } from '@/features/roles/schemas/role.schema'
import type { OpeningHours, RestaurantProfile } from '@/features/settings/schemas/settings.schema'

/** Password shared by every demo account. */
export const DEMO_PASSWORD = 'Apex@1234'

/** One deterministic test account per system role (shown on the login page in dev). */
export const DEMO_ACCOUNTS: {
  role: SystemRoleKey
  name: string
  email: string
  pin: string
  phone: string
  branchCodes: string[] | 'all'
}[] = [
  {
    role: 'owner',
    name: 'Ahmed Al Mansoori',
    email: 'owner@apexaora.ae',
    pin: '1111',
    phone: '+971501110001',
    branchCodes: 'all',
  },
  {
    role: 'manager',
    name: 'Sara Haddad',
    email: 'manager@apexaora.ae',
    pin: '2222',
    phone: '+971552220002',
    branchCodes: ['DXB-01', 'MAR-02'],
  },
  {
    role: 'cashier',
    name: 'Rahul Menon',
    email: 'cashier@apexaora.ae',
    pin: '3333',
    phone: '+971563330003',
    branchCodes: ['DXB-01'],
  },
  {
    role: 'waiter',
    name: 'Maria Santos',
    email: 'waiter@apexaora.ae',
    pin: '4444',
    phone: '+971524440004',
    branchCodes: ['DXB-01'],
  },
  {
    role: 'kitchen',
    name: 'Imran Qureshi',
    email: 'kitchen@apexaora.ae',
    pin: '5555',
    phone: '+971545550005',
    branchCodes: ['DXB-01'],
  },
  {
    role: 'storekeeper',
    name: 'Joseph Fernandes',
    email: 'storekeeper@apexaora.ae',
    pin: '6666',
    phone: '+971586660006',
    branchCodes: ['DXB-01', 'MAR-02'],
  },
  {
    role: 'accountant',
    name: 'Layla Nasser',
    email: 'accountant@apexaora.ae',
    pin: '7777',
    phone: '+971507770007',
    branchCodes: 'all',
  },
  {
    role: 'driver',
    name: 'Bilal Hussain',
    email: 'driver@apexaora.ae',
    pin: '8888',
    phone: '+971558880008',
    branchCodes: ['DXB-01'],
  },
]

export const ROLE_FIXTURES: Record<
  SystemRoleKey,
  { nameEn: string; nameAr: string; color: RoleColor; description: string }
> = {
  owner: {
    nameEn: 'Owner',
    nameAr: 'المالك',
    color: 'orange',
    description: 'Full access to every module, branch and setting.',
  },
  manager: {
    nameEn: 'Manager',
    nameAr: 'المدير',
    color: 'violet',
    description: 'Runs daily operations, staff and approvals for assigned branches.',
  },
  cashier: {
    nameEn: 'Cashier',
    nameAr: 'أمين الصندوق',
    color: 'emerald',
    description: 'Takes payments, applies discounts and manages the cash drawer.',
  },
  waiter: {
    nameEn: 'Waiter',
    nameAr: 'النادل',
    color: 'blue',
    description: 'Takes orders at tables, manages reservations and table status.',
  },
  kitchen: {
    nameEn: 'Kitchen',
    nameAr: 'المطبخ',
    color: 'rose',
    description: 'Works the kitchen display: prepares and bumps orders.',
  },
  storekeeper: {
    nameEn: 'Storekeeper',
    nameAr: 'أمين المخزن',
    color: 'amber',
    description: 'Manages stock levels, purchase orders and suppliers.',
  },
  accountant: {
    nameEn: 'Accountant',
    nameAr: 'المحاسب',
    color: 'cyan',
    description: 'Handles expenses, accounting, payroll approval and reports.',
  },
  driver: {
    nameEn: 'Driver',
    nameAr: 'السائق',
    color: 'slate',
    description: 'Delivers orders and updates delivery status.',
  },
}

export const BRANCH_FIXTURES = [
  {
    code: 'DXB-01',
    nameEn: 'Downtown Dubai',
    nameAr: 'وسط مدينة دبي',
    address: 'Shop G-12, Boulevard Plaza, Sheikh Mohammed bin Rashid Blvd, Downtown Dubai',
    phone: '+97144501200',
    email: 'downtown@apexaora.ae',
    managerName: 'Sara Haddad',
    tablesCount: 32,
    isMain: true,
    status: 'active' as const,
  },
  {
    code: 'MAR-02',
    nameEn: 'Dubai Marina',
    nameAr: 'دبي مارينا',
    address: 'Marina Walk, Al Habtoor Tower B, Dubai Marina',
    phone: '+97144501300',
    email: 'marina@apexaora.ae',
    managerName: 'Omar Farouk',
    tablesCount: 24,
    isMain: false,
    status: 'active' as const,
  },
  {
    code: 'JBR-03',
    nameEn: 'JBR — The Walk',
    nameAr: 'جي بي آر — ذا ووك',
    address: 'The Walk, Murjan 2, Jumeirah Beach Residence',
    phone: '+97144501400',
    email: 'jbr@apexaora.ae',
    managerName: 'Priya Nair',
    tablesCount: 28,
    isMain: false,
    status: 'active' as const,
  },
  {
    code: 'BBY-04',
    nameEn: 'Business Bay',
    nameAr: 'الخليج التجاري',
    address: 'Bay Square, Building 7, Business Bay',
    phone: '+97144501500',
    email: 'businessbay@apexaora.ae',
    managerName: '',
    tablesCount: 18,
    isMain: false,
    status: 'inactive' as const,
  },
]

const hours = (day: OpeningHours['day'], open: string, close: string): OpeningHours => ({
  day,
  isOpen: true,
  open,
  close,
})

export const PROFILE_FIXTURE: RestaurantProfile = {
  nameEn: 'Apex Aora Restaurant',
  nameAr: 'مطعم أبكس أورا',
  /** Served from /public so the URL stays stable across builds */
  logoUrl: '/brand/apex-aora-logo.webp',
  email: 'hello@apexaora.ae',
  phone: '+97144501200',
  address: 'Boulevard Plaza, Sheikh Mohammed bin Rashid Blvd, Downtown Dubai, UAE',
  trn: '100234567800003',
  currency: 'AED',
  vatPercent: 5,
  serviceChargePercent: 10,
  pricesIncludeVat: true,
  openingHours: [
    hours('mon', '07:00', '23:30'),
    hours('tue', '07:00', '23:30'),
    hours('wed', '07:00', '23:30'),
    hours('thu', '07:00', '01:00'),
    hours('fri', '07:00', '01:00'),
    hours('sat', '08:00', '01:00'),
    hours('sun', '08:00', '23:30'),
  ],
}

export const FIRST_NAMES = [
  'Mohammed',
  'Omar',
  'Khalid',
  'Yousef',
  'Hamdan',
  'Saeed',
  'Fatima',
  'Aisha',
  'Mariam',
  'Noura',
  'Hessa',
  'Reem',
  'Hassan',
  'Tariq',
  'Ali',
  'Karim',
  'Rania',
  'Huda',
  'Dina',
  'Lina',
  'Arjun',
  'Rahul',
  'Vikram',
  'Sanjay',
  'Anil',
  'Priya',
  'Deepa',
  'Kavya',
  'Suresh',
  'Ravi',
  'Joseph',
  'Mark',
  'John',
  'Paolo',
  'Jose',
  'Ana',
  'Grace',
  'Joy',
  'Cristina',
  'Usman',
  'Ayesha',
  'Zainab',
  'Nikhil',
  'Rohan',
  'Asif',
  'Sameer',
  'Fahad',
  'Nadia',
  'Elena',
  'Kofi',
]

export const LAST_NAMES = [
  'Al Hashimi',
  'Al Falasi',
  'Al Suwaidi',
  'Al Nuaimi',
  'Al Marzouqi',
  'Khoury',
  'Saleh',
  'Farouk',
  'Nair',
  'Sharma',
  'Pillai',
  'Iyer',
  'Kapoor',
  'DSouza',
  'Reyes',
  'Cruz',
  'Bautista',
  'Khan',
  'Malik',
  'Siddiqui',
  'Thomas',
  'Mathew',
  'Abdullah',
  'Rahman',
  'Mensah',
  'Petrova',
  'Aziz',
]

export const MENU_ITEMS = [
  { id: 'itm_machboos', nameEn: 'Chicken Machboos', nameAr: 'مجبوس دجاج', price: 58 },
  { id: 'itm_ouzi', nameEn: 'Lamb Ouzi', nameAr: 'أوزي لحم', price: 89 },
  { id: 'itm_grill', nameEn: 'Mixed Grill Platter', nameAr: 'مشاوي مشكلة', price: 115 },
  { id: 'itm_shawarma', nameEn: 'Shawarma Plate', nameAr: 'صحن شاورما', price: 38 },
  { id: 'itm_hummus', nameEn: 'Hummus Beiruti', nameAr: 'حمص بيروتي', price: 26 },
  { id: 'itm_fattoush', nameEn: 'Fattoush Salad', nameAr: 'سلطة فتوش', price: 28 },
  { id: 'itm_karak', nameEn: 'Karak Chai', nameAr: 'شاي كرك', price: 9 },
  { id: 'itm_luqaimat', nameEn: 'Luqaimat', nameAr: 'لقيمات', price: 24 },
  { id: 'itm_kunafa', nameEn: 'Kunafa Nabulsia', nameAr: 'كنافة نابلسية', price: 34 },
  { id: 'itm_lemonmint', nameEn: 'Fresh Lemon Mint', nameAr: 'ليمون بالنعناع', price: 18 },
]

export const INGREDIENTS = [
  { name: 'Basmati rice', unit: 'kg' },
  { name: 'Chicken thighs', unit: 'kg' },
  { name: 'Lamb shoulder', unit: 'kg' },
  { name: 'Chickpeas', unit: 'kg' },
  { name: 'Tahini', unit: 'L' },
  { name: 'Olive oil', unit: 'L' },
  { name: 'Saffron', unit: 'g' },
  { name: 'Evaporated milk', unit: 'can' },
  { name: 'Pita bread', unit: 'pack' },
  { name: 'Fresh mint', unit: 'bunch' },
]

export const SUPPLIERS = [
  'Al Islami Foods',
  'Barakat Fresh',
  'Emirates Poultry',
  'Gulf Dairy Co.',
  'Spice Souk Trading',
]

export const EXPENSE_CATEGORIES = [
  'Utilities (DEWA)',
  'Cleaning supplies',
  'Maintenance',
  'Marketing',
  'Delivery fees',
  'Packaging',
]

export const VOID_REASONS = [
  'Customer changed mind',
  'Wrong item punched',
  'Item unavailable',
  'Long wait time',
  'Duplicate order',
]

export const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36',
  'Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile Safari/604.1',
  'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 Chrome/131.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15',
]
