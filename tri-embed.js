
const alpha = 'abcdefghijklmnopqrstuvwxyz';
const latin = [...alpha].filter(x => !/[uwj]/.test(x)).join``;
const vowels = 'aeiov';

const encode = new TextEncoder().encode.bind(new TextEncoder());

const l2 = v => {
    const norm = Math.hypot(...v);
    return norm ? v.map(x => x / norm) : v;
};

const logNorm = v => l2(v.map(x =>
    Math.sign(x) * Math.log1p(Math.abs(x))
));

// 256 dimensions: UTF-8 byte histogram.
const byteEmbed = str => {
    const counts = Array(256).fill(0);

    for (const byte of encode(str)) {
        ++counts[byte];
    }

    return logNorm(counts);
};

// 676 dimensions: ordered ASCII character bigrams.
const pairEmbed = str => {
    const counts = Array(676).fill(0);
    const text = str.toLowerCase();

    for (let i = 0; i < text.length - 1; ++i) {
        const a = text.charCodeAt(i) - 97;
        const b = text.charCodeAt(i + 1) - 97;

        if (a >= 0 && a < 26 && b >= 0 && b < 26) {
            ++counts[a * 26 + b];
        }
    }

    return logNorm(counts);
};

// Latin normalization.
const normalizeLatin = str => str.toLowerCase()
    .replaceAll('u', 'v')
    .replaceAll('w', 'vv')
    .replaceAll('j', 'i');

const isVowel = c => vowels.includes(c);
const isLatin = c => c >= 'a' && c <= 'z';

// 604 dimensions: signed hashed unordered mixed trigrams.
const hashTrigram = (a, b, c) => {
    let hash = 2166136261;

    for (const ch of [a, b, c]) {
        hash ^= ch.charCodeAt(0);
        hash = Math.imul(hash, 16777619);
    }

    return hash >>> 0;
};


const trigramEmbed = str => {
    const counts = Array(604).fill(0);
    const text = normalizeLatin(str);

    for (let i = 0; i < text.length - 2; ++i) {
        const a = text[i];
        const b = text[i + 1];
        const c = text[i + 2];

        // Reject non-Latin characters.
        if (!isLatin(a) || !isLatin(b) || !isLatin(c)) continue;

        // Require at least one vowel AND one consonant.
        const hasVowel = isVowel(a) || isVowel(b) || isVowel(c);
        const hasConsonant = !isVowel(a) || !isVowel(b) || !isVowel(c);

        if (!hasVowel || !hasConsonant) continue;

        // Canonicalize: all permutations become identical.
        const canonical = [a, b, c].sort();

        // Hash only after filtering and canonicalization.
        const hash = hashTrigram(...canonical);

        let signHash = hash ^ 0x9e3779b9;
        signHash = Math.imul(
            signHash ^ (signHash >>> 16),
            0x85ebca6b
        );
        signHash = Math.imul(
            signHash ^ (signHash >>> 13),
            0xc2b2ae35
        );
        signHash ^= signHash >>> 16;

        counts[hash % 604] += signHash & 1 ? -1 : 1;
    }

    return logNorm(counts);
};


// Final 1,536-dimensional embedding.
const embed = (str, trigramWeight = 1) => {
    const pairs = pairEmbed(str);
    const trigrams = trigramEmbed(str);
    const bytes = byteEmbed(str);

    const characters = l2([
        ...pairs,
        ...trigrams.map(x => x * trigramWeight)
    ]);

    return l2([
        ...characters,
        ...bytes.map(x => x * 0.5)
    ]);
};
