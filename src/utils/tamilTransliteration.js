const VOWELS = [
  ['aa', 'ஆ', 'ா'], ['ii', 'ஈ', 'ீ'], ['uu', 'ஊ', 'ூ'],
  ['ee', 'ஏ', 'ே'], ['oo', 'ஓ', 'ோ'], ['oa', 'ஓ', 'ோ'], ['ai', 'ஐ', 'ை'], ['au', 'ஔ', 'ௌ'],
  ['a', 'அ', ''], ['i', 'இ', 'ி'], ['u', 'உ', 'ு'],
  ['e', 'எ', 'ெ'], ['o', 'ஒ', 'ொ'],
];

const CONSONANTS = [
  ['ksh', 'க்ஷ'], ['zh', 'ழ'], ['ng', 'ங'], ['nj', 'ஞ'],
  ['sh', 'ஷ'], ['ch', 'ச'], ['th', 'த'], ['dh', 'த'],
  ['ph', 'ப'], ['kh', 'க'], ['gh', 'க'], ['bh', 'ப'],
  ['N', 'ண'], ['T', 'ட'], ['D', 'ட'], ['L', 'ள'], ['R', 'ற'],
  ['k', 'க'], ['g', 'க'], ['c', 'ச'], ['j', 'ஜ'], ['s', 'ஸ'],
  ['t', 'த'], ['d', 'த'], ['n', 'ந'], ['p', 'ப'], ['b', 'ப'],
  ['m', 'ம'], ['y', 'ய'], ['r', 'ர'], ['l', 'ல'], ['v', 'வ'],
  ['w', 'வ'], ['z', 'ஸ'], ['h', 'ஹ'], ['f', 'ஃ'],
];

function matchToken(text, offset, tokens) {
  return tokens.find(([token]) => {
    const source = text.slice(offset, offset + token.length);
    return token === token.toLowerCase()
      ? source.toLowerCase() === token
      : source === token;
  });
}

function transliterateWord(word) {
  const text = word.length > 1 ? `${word[0].toLowerCase()}${word.slice(1)}` : word.toLowerCase();
  let output = '';
  let index = 0;
  while (index < text.length) {
    const consonant = matchToken(text, index, CONSONANTS);
    if (consonant) {
      const [token, tamil] = consonant;
      const afterConsonant = text.slice(index + token.length);
      const root = token === 'n' && /^a(?:kk|tt|t)/i.test(afterConsonant)
        ? 'ண'
        : token === 'n' && !/[aeiou]/i.test(afterConsonant)
          ? 'ன'
          : tamil;
      index += token.length;
      const vowel = matchToken(text, index, VOWELS);
      if (vowel) {
        output += root + vowel[2];
        index += vowel[0].length;
      } else {
        output += `${root}்`;
      }
      continue;
    }
    const vowel = matchToken(text, index, VOWELS);
    if (vowel) {
      output += vowel[1];
      index += vowel[0].length;
      continue;
    }
    output += text[index];
    index += 1;
  }
  return output;
}

export function transliterateTamilText(value) {
  return String(value ?? '').split(/(\s+)/).map((token) => {
    if (!/[A-Za-z]/.test(token) || /\d/.test(token) || /^[A-Z0-9/-]+$/.test(token)) return token;
    return transliterateWord(token);
  }).join('');
}

export function installTamilInputSupport(enabled) {
  if (typeof document === 'undefined') return () => {};
  const pending = new WeakSet();
  const inputValueSetter = (element) => {
    const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    return Object.getOwnPropertyDescriptor(prototype, 'value')?.set;
  };
  const supportsTextTyping = (element) => {
    if (!(element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement)) return false;
    if (element.disabled || element.readOnly || element.hasAttribute('data-no-tamil-transliteration')) return false;
    if (element instanceof HTMLInputElement && !['text', 'search'].includes(element.type)) return false;
    return !['numeric', 'decimal', 'tel', 'none'].includes(element.inputMode);
  };
  const applyTransliteration = (element) => {
    const setter = inputValueSetter(element);
    if (!setter) return;
    const current = element.value;
    const caret = element.selectionStart ?? current.length;
    const next = transliterateTamilText(current);
    if (next === current) return;
    const nextCaret = transliterateTamilText(current.slice(0, caret)).length;
    setter.call(element, next);
    if (typeof element.setSelectionRange === 'function') element.setSelectionRange(nextCaret, nextCaret);
    pending.add(element);
    element.dispatchEvent(new Event('input', { bubbles: true }));
    pending.delete(element);
  };
  const onInput = (event) => {
    const element = event.target;
    if (!enabled || pending.has(element) || !supportsTextTyping(element) || event.isComposing) return;
    if (event.inputType !== 'insertText' || !/\s/.test(event.data || '')) return;
    queueMicrotask(() => {
      if (element.isConnected) applyTransliteration(element);
    });
  };
  const onFocusOut = (event) => {
    const element = event.target;
    if (enabled && supportsTextTyping(element)) applyTransliteration(element);
  };

  document.documentElement.lang = enabled ? 'ta-IN' : 'en-IN';
  window.dispatchEvent(new CustomEvent('360auto:input-language', {
    detail: enabled ? 'ta-IN' : 'en-IN',
  }));
  document.addEventListener('input', onInput, true);
  document.addEventListener('focusout', onFocusOut, true);
  return () => {
    document.removeEventListener('input', onInput, true);
    document.removeEventListener('focusout', onFocusOut, true);
  };
}
