const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'been', 'being', 'by', 'can', 'could',
  'did', 'do', 'does', 'for', 'from', 'had', 'has', 'have', 'he', 'her', 'here',
  'hers', 'him', 'his', 'how', 'i', 'if', 'in', 'into', 'is', 'it', 'its', 'just',
  'may', 'me', 'might', 'more', 'most', 'my', 'no', 'not', 'of', 'on', 'or', 'our',
  'out', 'she', 'should', 'so', 'some', 'such', 'than', 'that', 'the', 'their',
  'them', 'then', 'there', 'these', 'they', 'this', 'those', 'to', 'too', 'up',
  'us', 'was', 'we', 'were', 'what', 'when', 'where', 'which', 'who', 'why', 'will',
  'with', 'would', 'you', 'your',
]);

export function tokenize(text) {
  return (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));
}

/**
 * Selects top-K chunks most relevant to a query using TF-IDF / BM25-inspired scoring.
 */
export function selectRelevantChunks(chunks, query, topK = 12, maxTotalChars = 36000) {
  if (!chunks || chunks.length === 0) return [];
  const queryTerms = tokenize(query);
  if (queryTerms.length === 0) {
    return selectBalancedChunks(chunks, maxTotalChars).slice(0, topK);
  }

  const N = chunks.length;
  const docTokens = chunks.map((c) => tokenize(`${c.relative_path || c.relativePath || ''} ${c.source_label || c.sourceLabel || ''} ${c.content}`));
  const avgDocLen = docTokens.reduce((sum, t) => sum + t.length, 0) / Math.max(1, N);

  const df = new Map();
  for (const tokens of docTokens) {
    const unique = new Set(tokens);
    for (const term of unique) {
      df.set(term, (df.get(term) || 0) + 1);
    }
  }

  const k1 = 1.4;
  const b = 0.75;

  const scored = chunks.map((chunk, idx) => {
    const tokens = docTokens[idx];
    const tf = new Map();
    for (const t of tokens) {
      tf.set(t, (tf.get(t) || 0) + 1);
    }

    let score = 0;
    const docLen = tokens.length || 1;
    for (const qTerm of queryTerms) {
      const freq = tf.get(qTerm) || 0;
      if (freq === 0) continue;
      const termDf = df.get(qTerm) || 0;
      const idf = Math.log(1 + (N - termDf + 0.5) / (termDf + 0.5));
      const num = freq * (k1 + 1);
      const denom = freq + k1 * (1 - b + b * (docLen / Math.max(1, avgDocLen)));
      score += idf * (num / denom);
    }

    // Small phrase boost
    const lowerContent = chunk.content.toLowerCase();
    const lowerQuery = query.toLowerCase().trim();
    if (lowerQuery.length > 4 && lowerContent.includes(lowerQuery)) {
      score += 3;
    }

    return { chunk, score };
  });

  scored.sort((aItem, bItem) => bItem.score - aItem.score);

  const selected = [];
  let totalChars = 0;
  for (const item of scored) {
    if (selected.length >= topK) break;
    if (totalChars + item.chunk.content.length > maxTotalChars && selected.length > 0) continue;
    selected.push(item.chunk);
    totalChars += item.chunk.content.length;
  }

  return selected;
}

/**
 * Selects balanced chunks across all files in a study set for broad quiz coverage.
 */
export function selectBalancedChunks(chunks, maxTotalChars = 48000) {
  if (!chunks || chunks.length === 0) return [];

  const byFile = new Map();
  for (const chunk of chunks) {
    const key = chunk.file_id || chunk.fileId || chunk.relative_path || 'default';
    if (!byFile.has(key)) byFile.set(key, []);
    byFile.get(key).push(chunk);
  }

  const queues = Array.from(byFile.values());
  const selected = [];
  let totalChars = 0;
  let round = 0;

  while (true) {
    let addedInRound = false;
    for (const queue of queues) {
      if (round < queue.length) {
        const chunk = queue[round];
        if (totalChars + chunk.content.length <= maxTotalChars || selected.length === 0) {
          selected.push(chunk);
          totalChars += chunk.content.length;
          addedInRound = true;
        }
      }
    }
    if (!addedInRound) break;
    round++;
  }

  return selected;
}

export function formatChunksForPrompt(chunks) {
  return chunks
    .map((c) => {
      const file = c.relative_path || c.relativePath || c.original_name || 'Notes';
      const sec = c.source_label || c.sourceLabel || 'Section';
      return `[SOURCE FILE: ${file} | SECTION: ${sec}]\n${c.content}`;
    })
    .join('\n\n---\n\n');
}
