// Every interface string as [English, Arabic].
export const DICT = {
  "common.switchLanguage": ["Switch language", "تغيير اللغة"],
  "layer.asphalt": ["Asphalt surface", "الطبقة الإسفلتية"],
  "layer.base": ["Base course", "طبقة الأساس"],
  "layer.subbase": ["Subbase course", "طبقة ما تحت الأساس"],
  "layer.subgrade": ["Subgrade", "التربة الطبيعية"],
  "section.total": ["Total pavement thickness", "السماكة الكلية للرصف"],
} as const satisfies Record<string, readonly [string, string]>;

export type DictKey = keyof typeof DICT;
