// Conventional Hafs verse boundaries, cross checked against the Quran Foundation
// Content API Juz mappings: https://api-docs.quran.com/docs/content_apis_versioned/4.0.0/list-juzs/
// The API's verse_mapping format is documented at https://qul.tarteel.ai/resources/quran-metadata/juz?tab=docs
export const JUZ_STARTS = [
  [1, 1], [2, 142], [2, 253], [3, 93], [4, 24], [4, 148], [5, 82], [6, 111], [7, 88], [8, 41],
  [9, 93], [11, 6], [12, 53], [15, 1], [17, 1], [18, 75], [21, 1], [23, 1], [25, 21], [27, 56],
  [29, 46], [33, 31], [36, 28], [39, 32], [41, 47], [46, 1], [51, 31], [58, 1], [67, 1], [78, 1],
].map(([surahNumber, ayahNumber], index) => ({ number: index + 1, surahNumber, ayahNumber }));

export const JUZ_BOUNDARY_SOURCES = [
  'Quran Foundation Content API: https://api-docs.quran.com/docs/content_apis_versioned/4.0.0/list-juzs/',
  'Quranic Universal Library Juz metadata docs: https://qul.tarteel.ai/resources/quran-metadata/juz?tab=docs',
];
