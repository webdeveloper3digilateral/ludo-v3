// utils/Profanity.js
import { RegExpMatcher, englishDataset, englishRecommendedTransformers } from 'obscenity';
 
const matcher = new RegExpMatcher({
  ...englishDataset.build(),
  ...englishRecommendedTransformers,
});
 
export const hasProfanity = (text) => {
  return matcher.hasMatch(text);
};
 
export const cleanProfanity = (text) => {
  const matches = matcher.getAllMatches(text);
 
  if (matches.length === 0) return text;
 
  let cleaned = text;
  // Replace bad words with asterisks
  matches.forEach(match => {
    const badWord = text.substring(match.startIndex, match.endIndex);
    cleaned = cleaned.replace(badWord, '*'.repeat(badWord.length));
  });
 
  return cleaned;
};
 
 