export const DEFAULT_QUESTIONS = [
  "Tell me about yourself.",
  "What is your greatest strength?",
  "What is your greatest weakness?",
  "Describe a challenge you faced at work and how you overcame it.",
  "Where do you see yourself in 5 years?",
  "Why do you want to work here?",
  "Tell me about a time you worked in a team.",
  "Describe a situation where you showed leadership.",
  "How do you prioritize tasks when you have multiple deadlines?",
  "How do you handle receiving critical feedback?",
  "Tell me about a project you are proud of.",
  "What motivates you in your work?",
  "How do you approach learning a new technology?",
  "Describe a time you failed and what you learned from it.",
];

export function randomQuestion(pool: string[], exclude?: string) {
  const others = pool.filter((q) => q !== exclude);
  return others[Math.floor(Math.random() * others.length)] ?? pool[0];
}
