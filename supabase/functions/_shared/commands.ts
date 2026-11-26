export interface BotCommandDefinition {
  command: string;
  description: string;
}

export const BOT_COMMANDS: BotCommandDefinition[] = [
  { command: "start", description: "القائمة الرئيسية وحالة الخزانة" },
  { command: "add", description: "إضافة قطعة ملابس جديدة" },
  { command: "outfit", description: "اقتراح طقم ذكي حسب الجو والمناسبة" },
  { command: "wearing", description: "عرض وإدارة ما أرتديه الآن" },
  { command: "clothes", description: "تصفح كل الملابس" },
  { command: "clean", description: "الملابس النظيفة الجاهزة" },
  { command: "dirty", description: "الملابس المتسخة وحقيبة الغسيل" },
  { command: "laundry", description: "إدارة الغسيل والدفعات" },
  { command: "washed", description: "تسجيل الغسل والعودة للإقامة" },
  { command: "home", description: "الملابس الموجودة في البيت (بوسعادة)" },
  { command: "dorm", description: "الملابس الموجودة في الإقامة (بومرداس)" },
  { command: "travel", description: "التخطيط للسفر وتجهيز الحقيبة" },
  { command: "arrived", description: "تأكيد الوصول ونقل الملابس" },
  { command: "favorites", description: "الملابس والأطقم المفضلة" },
  { command: "history", description: "سجل اللبس والنشاطات الأخيرة" },
  { command: "stats", description: "إحصائيات الخزانة والاستهلاك" },
  { command: "shopping", description: "قائمة المشتريات والنواقص" },
  { command: "settings", description: "الإعدادات والموقع الحالي" },
  { command: "reminders", description: "التذكيرات الذكية وحالتها" },
  { command: "web", description: "فتح تطبيق الويب" },
  { command: "cancel", description: "إلغاء العملية الحالية" },
  { command: "help", description: "مركز المساعدة والأمثلة التفاعلية" },
];
