export const languages = [
  { code: 'en', name: 'English', englishName: 'English', direction: 'ltr' },
  { code: 'te', name: 'తెలుగు', englishName: 'Telugu', direction: 'ltr' },
  { code: 'ur', name: 'اردو', englishName: 'Urdu', direction: 'rtl' },
  { code: 'hi', name: 'हिन्दी', englishName: 'Hindi', direction: 'ltr' },
  { code: 'ta', name: 'தமிழ்', englishName: 'Tamil', direction: 'ltr' },
  { code: 'ml', name: 'മലയാളം', englishName: 'Malayalam', direction: 'ltr' },
  { code: 'kn', name: 'ಕನ್ನಡ', englishName: 'Kannada', direction: 'ltr' },
];

export function isSupportedLanguage(code) {
  return languages.some((lang) => lang.code === code);
}

export function getLanguageInfo(code) {
  return languages.find((lang) => lang.code === code) || languages[0];
}

export function getLanguageDirection(code) {
  return getLanguageInfo(code)?.direction === 'rtl' ? 'rtl' : 'ltr';
}
