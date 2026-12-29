import { mathAnswer } from './math.ts';

export const modes = ['Homework helper', 'Math tutor', 'Writing coach', 'Quiz mode'] as const;
export type Mode = typeof modes[number];
export type Entry = { question: string; answer: string; quiz?: number };
export type Thread = { id: string; title: string; entries: Entry[]; saved: boolean };

export const topics = [
  ['Photosynthesis', 'photosynthesis|plants|chlorophyll', 'Plants use sunlight to turn water and carbon dioxide into sugar. Oxygen is released along the way.', 'Chlorophyll in the chloroplasts absorbs light. The light reactions split water and store energy. The Calvin cycle uses that energy to build sugars from carbon dioxide.', 'What gas do plants release during photosynthesis?', 'oxygen|o2'],
  ['Newton’s laws of motion', 'newton|forces|inertia|acceleration', '1. Inertia: motion stays the same unless a net force acts.\n2. Acceleration: net force equals mass times acceleration (F = ma).\n3. Interaction: forces come in equal and opposite pairs on different objects.', 'A 2 kg cart with a net force of 6 N accelerates at 6 ÷ 2 = 3 m/s². While you push the cart, the cart pushes back on you.', 'A 4 kg cart experiences a net force of 12 N. What is its acceleration in m/s²?', '3|three'],
  ['The water cycle', 'water cycle|evaporation|precipitation|condensation', 'Water circulates between Earth’s surface and the atmosphere through evaporation, condensation and precipitation.', 'Sunlight supplies energy for liquid water to evaporate. Water vapor cools to form cloud droplets. When droplets grow heavy, rain falls. Runoff and groundwater carry water back to rivers and oceans.', 'What is the change from water vapor to liquid called?', 'condensation'],
  ['Solving linear equations', 'linear equation|algebra|solve for x', 'Isolate the unknown by performing the same operation on both sides. Undo addition or subtraction first, then multiplication or division.', 'Example: 3x + 5 = 20\n1. Subtract 5 from both sides: 3x = 15.\n2. Divide both sides by 3: x = 5.\n3. Check: 3 × 5 + 5 = 20.', 'Solve for x: 2x + 6 = 20.', '7|seven'],
  ['Writing a strong essay', 'essay|topic sentence|thesis|paragraph', 'Begin with a question. Write a thesis that gives your answer. Each body paragraph should make one claim, provide evidence and explain how that evidence supports the thesis.', 'For an essay about school gardens, try: “School gardens make science easier to understand because students can watch concepts like germination happen.” Close by explaining why that matters.', 'What do we call the central claim of an essay?', 'thesis|thesis statement'],
  ['The Pythagorean theorem', 'pythag|hypotenuse|right triangle', 'In a right triangle, a² + b² = c². The hypotenuse c is opposite the right angle.', 'For legs 3 and 4, square each and add: 9 + 16 = 25. Take the positive square root: c = 5.', 'A right triangle has legs of 6 and 8. How long is the hypotenuse?', '10|ten'],
  ['Cell structure', 'cell|mitochondri|nucleus|biology', 'The cell is the basic unit of life. In a typical animal cell, a membrane controls what passes through, a nucleus holds most of the DNA, and mitochondria supply usable energy.', 'Plant cells also have a rigid cell wall. The green parts of a plant have chloroplasts that perform photosynthesis.', 'Which organelles make most ATP in an animal cell?', 'mitochondria|mitochondrion'],
  ['The solar system', 'planet|solar system|space|astronomy', 'The eight planets orbiting the Sun are Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus and Neptune, in that order.', 'The inner four are rocky. Jupiter and Saturn are gas giants, while Uranus and Neptune are ice giants. Gravity keeps them in orbit.', 'Which planet is closest to the Sun?', 'mercury'],
  ['Fractions', 'fractions|denominator|numerator', 'A fraction represents equal parts of a whole. The denominator tells you how many equal parts make the whole. The numerator counts the parts you have.', 'To add 1/2 and 1/3, use the common denominator 6. Rewrite the two fractions as 3/6 and 2/6. Adding gives 5/6.', 'What is 1/4 + 2/4 as a fraction?', '3/4|three quarters'],
  ['The quadratic formula', 'quadratic|discriminant', 'For ax² + bx + c = 0, with a ≠ 0, the roots are x = (−b ± √(b² − 4ac)) / (2a).', 'For x² − 5x + 6 = 0, a = 1, b = −5, c = 6. The discriminant is 25 − 24 = 1. The roots are (5 + 1)/2 = 3 and (5 − 1)/2 = 2.', 'How many distinct real roots does a quadratic with a positive discriminant have?', '2|two'],
  ['Parts of speech', 'noun|verb|adjective|parts of speech|grammar', 'A noun names something. A verb expresses action or a state. An adjective describes a noun, and an adverb can modify a verb.', 'In “The tiny duck swims quickly,” duck is the noun, swims is the verb, tiny is the adjective and quickly is the adverb.', 'What part of speech is “yellow” in “a yellow duck”?', 'adjective'],
  ['Atoms and elements', 'atom|electron|proton|chemistry|periodic table', 'An atom has a nucleus of protons and usually neutrons, with electrons around it. The number of protons determines the element.', 'Carbon has six protons. A neutral carbon atom also has six electrons. Changing the number of neutrons produces a different isotope of carbon.', 'What is the positively charged particle in an atomic nucleus?', 'proton|protons'],
  ['The French Revolution', 'french revolution|bastille', 'The French Revolution began in 1789. Widespread inequality, a financial crisis and rising food prices helped fuel opposition to royal rule.', 'The storming of the Bastille became a symbol of the revolution. France eventually abolished the monarchy and declared a republic in 1792.', 'In what year was the Bastille stormed?', '1789'],
  ['Romeo and Juliet', 'romeo|juliet|shakespeare', 'Shakespeare’s tragedy follows two lovers from rival families. Their secret relationship brings personal loyalty into conflict with family expectations.', 'For a theme paragraph, connect the opening street fight to the final reconciliation. How does the cost of the feud change the families’ behavior?', 'What is Romeo’s family name?', 'montague'],
];

export const starters: Thread[] = [3, 0, 4, 1].map(index => {
  const [title, , summary, example] = topics[index];
  return { id: `example-${index}`, title, saved: false, entries: [{ question: `Explain: ${title}`, answer: summary + '\n\n' + example }] };
});

function writing(text: string) {
  const words = text.split(/\s+/);
  const sentences = text.split(/[.!?]+/).filter(s => s.trim());
  const tips = [];
  const repeat = text.match(/\b(\w+)\s+\1\b/i);
  if (repeat) tips.push(`Look for a repeated word in “${repeat[0]}”.`);
  if (/^[a-z]/.test(text)) tips.push('Start the opening sentence with a capital letter.');
  if (!/[.!?”"]$/.test(text)) tips.push('Add punctuation at the end.');
  const long = sentences.find(s => s.trim().split(/\s+/).length > 25);
  if (long) tips.push(`Try splitting the sentence beginning “${long.trim().slice(0, 32)}…” into two ideas.`);
  if (!tips.length) tips.push('No basic punctuation or repetition issues stood out. Read each sentence aloud and replace any vague words with specific details.');
  return `Writing check · ${words.length} words · ${sentences.length} sentence${sentences.length === 1 ? '' : 's'}\n\n${tips.map(t => '• ' + t).join('\n')}`;
}

export function respond(question: string, mode: Mode, steps: boolean, previous?: Entry): Entry {
  const lower = question.toLowerCase().replace(/[?!.,]+$/, '');
  const match = topics.findIndex(t => t[1].split('|').some(s => lower.includes(s)));
  if (previous?.quiz !== undefined && !/^(?:quiz|next|skip)/.test(lower)) {
    const topic = topics[previous.quiz];
    const correct = topic[5].split('|').includes(lower.replace(/^(?:x\s*=\s*|it is |the |a |an )/, ''));
    return { question, answer: `${correct ? 'Correct!' : `The answer is ${topic[5].split('|')[0]}.`}\n\n${topic[2]}\n\nType “next” for another question.` };
  }
  if (mode === 'Quiz mode' || /^(?:quiz|test me|next|skip)/.test(lower)) {
    const quiz = match >= 0 ? match : Math.floor(Math.random() * topics.length);
    return { question, quiz, answer: topics[quiz][4] };
  }
  const math = mathAnswer(question, steps);
  if (math) return { question, answer: math };
  if (mode === 'Writing coach' || lower.startsWith('check my writing') || question.split(/\s+/).length > 32) {
    return { question, answer: writing(question.replace(/^check my writing:\s*/i, '')) };
  }
  if (match >= 0) return { question, answer: topics[match][2] + (steps ? '\n\n' + topics[match][3] : '') };
  if (previous && /example|explain more|step by step/.test(lower)) {
    const topic = topics.find(t => previous.answer.includes(t[2]));
    if (topic) return { question, answer: topic[3] };
  }
  if (/^hi$|^hello|^hey|^help$/.test(lower)) return { question, answer: 'Hi! Give me an equation, paste a paragraph for a writing check, or type “quiz me” to practice.' };
  return { question, answer: mode === 'Math tutor' ? 'Try a calculation or a linear equation with x. For example: 3(2x − 4) = 18.' : 'My local study guide covers these topics. Pick one, type a calculation or paste a paragraph to check.\n\n' + topics.map(t => t[0]).join(' · ') };
}
