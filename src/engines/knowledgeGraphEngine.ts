import type {
  CorpusDocument,
  DocumentChunk,
  GraphDocumentNode,
  GraphEdge,
  GraphEntityNode,
  GraphEvidenceExcerpt,
  KnowledgeEntityCategory,
  KnowledgeGraphData,
} from '../types/rag';
import { splitIntoSentenceSpans, stripDiacritics } from './tokenizer';

interface CanonicalEntityRule {
  id: string;
  label: string;
  category: KnowledgeEntityCategory;
  patterns: RegExp[];
}

const CANONICAL_ENTITY_RULES: CanonicalEntityRule[] = [
  {
    id: 'ent-soc2-type-ii',
    label: 'SOC2 Type II',
    category: 'security',
    patterns: [
      /\bSOC\s*2\s*Type\s*II\b/i,
      /\bSOC\s*2\b/i,
      /\bTrust\s+Services\s+Criteria\b/i,
      /\bCC6(?:\.\d+)?\b/i,
      /\bCC7\.4\b/i,
    ],
  },
  {
    id: 'ent-decree-13-pdpd',
    label: 'Decree 13 PDPD',
    category: 'compliance',
    patterns: [
      /\bDecree\s*13(?:\/2023\/ND-CP)?\b/i,
      /\bNghi\s*dinh\s*13(?:\/2023\/ND-CP)?\b/i,
      /\bPDPD\b/i,
      /\bPersonal\s+Data\s+Protection\b/i,
    ],
  },
  {
    id: 'ent-redis-lua',
    label: 'Redis Lua',
    category: 'architecture',
    patterns: [
      /\bRedis\s+Lua\b/i,
      /\bSET\s+voucher:lock/i,
      /\bNX\s+PX\s+15000\b/i,
      /\bX-Idempotency-Key\b/i,
      /\bdistributed\s+Redis\s+locks?\b/i,
    ],
  },
  {
    id: 'ent-sla-9995',
    label: 'SLA 99.95%',
    category: 'architecture',
    patterns: [
      /\b99\.95\s*(?:%|percent)\b/i,
      /\bavailability\s+SLO\b/i,
      /\bresponse\s+SLAs?\b/i,
      /\bSEV-1\s+Critical\b/i,
      /\b72-?[Hh]our\b/i,
      /\bwithin\s+72\s+hours\b/i,
    ],
  },
  {
    id: 'ent-pii-redaction',
    label: 'PII Redaction',
    category: 'security',
    patterns: [
      /\bPII\s+redaction\b/i,
      /\bPre-Index\s+PII\b/i,
      /\bLuhn\s+checksum\b/i,
      /\bmasked\s+prior\s+to\s+LLM\b/i,
      /\bDLP\s+canary\b/i,
    ],
  },
  {
    id: 'ent-rrf-hybrid-rag',
    label: 'RRF k=60 / Hybrid RAG',
    category: 'ai-rag',
    patterns: [
      /\bRRF\s*(?:k\s*=\s*60)?\b/i,
      /\bHybrid\s+RAG\b/i,
      /\bhybrid\s+BM25\b/i,
      /\bRetrieval-Augmented\s+Generation\b/i,
      /\bRAG\s+indexing\s+pipelines?\b/i,
      /\bcross-encoder\b/i,
    ],
  },
  {
    id: 'ent-encryption-aes256',
    label: 'Encryption AES-256',
    category: 'security',
    patterns: [
      /\bAES-256-GCM\b/i,
      /\bAES-256\b/i,
      /\bencrypted\s+at\s+rest\b/i,
      /\bTLS\s+1\.3\b/i,
      /\bheightened\s+technical\s+safeguards,\s*encryption\b/i,
    ],
  },
  {
    id: 'ent-citation-faithfulness',
    label: 'Citation Faithfulness',
    category: 'ai-rag',
    patterns: [
      /\bcitation\s+faithfulness\b/i,
      /\bfaithfulness\s+auditing\b/i,
      /\bgroundedness\s+auditing\b/i,
      /\bverbatim\s+citations\b/i,
    ],
  },
  {
    id: 'ent-vector-embeddings',
    label: 'Vector Embeddings',
    category: 'ai-rag',
    patterns: [
      /\bvector\s+embeddings\b/i,
      /\bvector\s+stores?\b/i,
      /\bdense\s+GPU\s+embedding\b/i,
      /\bHNSW\s+vector\b/i,
    ],
  },
  {
    id: 'ent-sql-rowversion',
    label: 'SQL ROWVERSION',
    category: 'architecture',
    patterns: [
      /\bROWVERSION\b/i,
      /\bSQL\s+Server\b/i,
      /\boptimistic\s+concurrency\b/i,
      /\bHTTP\s+409\s+Conflict\b/i,
      /\bSQL\s+databases?\b/i,
    ],
  },
  {
    id: 'ent-dotnet-dapper',
    label: '.NET 8 & Dapper',
    category: 'architecture',
    patterns: [
      /\.NET\s*8\b/i,
      /\bDapper\b/i,
      /\b5,000\s+requests\s+per\s+second\b/i,
      /\b45ms\b/i,
    ],
  },
  {
    id: 'ent-keycloak-iam',
    label: 'Keycloak OAuth & IAM',
    category: 'security',
    patterns: [
      /\bKeycloak\b/i,
      /\bOAuth\s+2\.0\b/i,
      /\bZero-Trust\s+Identity\b/i,
      /\bOIDC\b/i,
      /\bFIDO2\b/i,
    ],
  },
  {
    id: 'ent-department-a05',
    label: 'Department A05 / Form 03',
    category: 'compliance',
    patterns: [
      /\bDepartment\s+A05\b/i,
      /\bCuc\s+A05\b/i,
      /\bForm\s+03\b/i,
      /\bDPIA\b/i,
      /\bCross-Border\s+Transfer\b/i,
    ],
  },
  {
    id: 'ent-prompt-injection',
    label: 'Prompt Injection Firewall',
    category: 'security',
    patterns: [
      /\bPrompt\s+Injection\s+Firewall\b/i,
      /\bprompt-injection\b/i,
      /\bcontrol-token\s+smuggling\b/i,
      /\bZero\s+Training\s+Retention\b/i,
    ],
  },
  {
    id: 'ent-kms-worm-audit',
    label: 'AWS KMS & WORM 365d',
    category: 'security',
    patterns: [
      /\bAWS\s+KMS\b/i,
      /\b90\s+days\b/i,
      /\bWORM\b/i,
      /\b365\s+days\b/i,
    ],
  },
  {
    id: 'ent-arr-rule-of-40',
    label: 'FY2025 ARR $148.6M',
    category: 'finance',
    patterns: [
      /\$148\.6\s*million\b/i,
      /\bRule\s+of\s+40\b/i,
      /\b81\.4\s*(?:%|percent)\b/i,
      /\bNet\s+Dollar\s+Retention\b/i,
      /\bFree\s+Cash\s+Flow\b/i,
    ],
  },
];

const DYNAMIC_TECH_CANDIDATES: Array<{
  id: string;
  label: string;
  category: KnowledgeEntityCategory;
  pattern: RegExp;
}> = [
  { id: 'ent-dyn-qdrant', label: 'Qdrant HNSW', category: 'ai-rag', pattern: /\bQdrant\b/i },
  { id: 'ent-dyn-k8s', label: 'Kubernetes', category: 'architecture', pattern: /\bKubernetes\b/i },
  { id: 'ent-dyn-otel', label: 'OpenTelemetry', category: 'architecture', pattern: /\bOpenTelemetry\b/i },
  { id: 'ent-dyn-eu-ai-act', label: 'EU AI Act', category: 'compliance', pattern: /\bEuropean\s+Union\s+AI\s+Act\b|\bEU\s+AI\s+Act\b/i },
  { id: 'ent-dyn-vault', label: 'HashiCorp Vault', category: 'security', pattern: /\bHashiCorp\s+Vault\b/i },
  { id: 'ent-dyn-quantization', label: 'INT8 Quantization', category: 'ai-rag', pattern: /\bint8\b|\bquantization\b/i },
];

const GRAPH_WIDTH = 760;
const GRAPH_HEIGHT = 440;

function extractContextualQuote(
  chunkText: string,
  matchStartInChunk: number,
  matchEndInChunk: number
): string {
  const sentences = splitIntoSentenceSpans(chunkText, 0);
  for (const s of sentences) {
    if (
      matchStartInChunk >= s.startOffset &&
      matchStartInChunk <= s.endOffset &&
      !/^#{1,4}\s+/.test(s.text)
    ) {
      const cleaned = s.text.replace(/^[-*•]\s+/, '').trim();
      return cleaned.length > 260 ? cleaned.slice(0, 257).trimEnd() + '...' : cleaned;
    }
  }
  const winStart = Math.max(0, matchStartInChunk - 80);
  const winEnd = Math.min(chunkText.length, matchEndInChunk + 120);
  const snippet = chunkText.slice(winStart, winEnd).replace(/\s+/g, ' ').trim();
  return snippet.length > 260 ? snippet.slice(0, 257).trimEnd() + '...' : snippet;
}

function findFirstMatchInFolded(
  rawText: string,
  patterns: RegExp[]
): { matchText: string; startInChunk: number; endInChunk: number; matchCount: number } | null {
  const folded = stripDiacritics(rawText);
  let bestStart = Number.POSITIVE_INFINITY;
  let bestEnd = 0;
  let totalCount = 0;

  for (const pat of patterns) {
    const flags = pat.flags.includes('g') ? pat.flags : pat.flags + 'g';
    const re = new RegExp(pat.source, flags);
    let m: RegExpExecArray | null;
    while ((m = re.exec(folded)) !== null) {
      totalCount++;
      if (m.index < bestStart) {
        bestStart = m.index;
        bestEnd = m.index + m[0].length;
      }
      if (m[0].length === 0) break;
    }
  }

  if (totalCount === 0 || !Number.isFinite(bestStart)) return null;
  const safeStart = Math.min(bestStart, rawText.length);
  const safeEnd = Math.min(bestEnd, rawText.length);
  return {
    matchText: rawText.slice(safeStart, safeEnd) || folded.slice(bestStart, bestEnd),
    startInChunk: safeStart,
    endInChunk: safeEnd,
    matchCount: totalCount,
  };
}

function computeDeterministicLayout(
  docNodes: GraphDocumentNode[],
  entityNodes: GraphEntityNode[]
): void {
  const cx = GRAPH_WIDTH / 2;
  const cy = GRAPH_HEIGHT / 2;

  // 1. Place document hubs symmetrically on a balanced inner-mid ellipse
  const docCount = Math.max(1, docNodes.length);
  const docRx = docCount <= 4 ? 225 : 245;
  const docRy = docCount <= 4 ? 128 : 142;

  // Fixed aesthetically balanced angles for 4 docs (top-left, top-right, bottom-right, bottom-left)
  const fourAngles = [-Math.PI * 0.78, -Math.PI * 0.22, Math.PI * 0.22, Math.PI * 0.78];

  docNodes.forEach((doc, i) => {
    const angle =
      docCount === 4
        ? fourAngles[i]
        : -Math.PI / 2 + (2 * Math.PI * i) / docCount;
    doc.x = Math.round(cx + Math.cos(angle) * docRx);
    doc.y = Math.round(cy + Math.sin(angle) * docRy);
  });

  const docPosMap = new Map<string, { x: number; y: number }>();
  for (const d of docNodes) {
    docPosMap.set(d.docId, { x: d.x, y: d.y });
  }

  // 2. Seed entity positions:
  //    - Cross-doc bridge entities: near centroid of their connected documents with deterministic radial offset
  //    - Single-doc entities: fanned cleanly around their parent document hub
  const bridgeEntities = entityNodes.filter((e) => e.isCrossDoc);
  const singleEntitiesByDoc = new Map<string, GraphEntityNode[]>();

  bridgeEntities.forEach((ent, idx) => {
    let sx = 0;
    let sy = 0;
    let count = 0;
    for (const docId of ent.connectedDocIds) {
      const p = docPosMap.get(docId);
      if (p) {
        sx += p.x;
        sy += p.y;
        count++;
      }
    }
    const baseX = count > 0 ? sx / count : cx;
    const baseY = count > 0 ? sy / count : cy;
    const spreadAngle = (2 * Math.PI * idx) / Math.max(1, bridgeEntities.length) - Math.PI / 4;
    const spreadR = bridgeEntities.length > 1 ? 58 + (idx % 2) * 28 : 0;
    ent.x = baseX * 0.55 + cx * 0.45 + Math.cos(spreadAngle) * spreadR;
    ent.y = baseY * 0.55 + cy * 0.45 + Math.sin(spreadAngle) * spreadR * 0.75;
  });

  for (const ent of entityNodes) {
    if (ent.isCrossDoc) continue;
    const parentId = ent.connectedDocIds[0] ?? '';
    const list = singleEntitiesByDoc.get(parentId) ?? [];
    list.push(ent);
    singleEntitiesByDoc.set(parentId, list);
  }

  for (const [docId, list] of singleEntitiesByDoc.entries()) {
    const parent = docPosMap.get(docId) ?? { x: cx, y: cy };
    const outwardAngle = Math.atan2(parent.y - cy, parent.x - cx);
    const fanSpread = Math.min(Math.PI * 0.9, 0.52 * Math.max(1, list.length - 1));
    list.forEach((ent, idx) => {
      const frac = list.length === 1 ? 0 : idx / (list.length - 1) - 0.5;
      const a = outwardAngle + frac * fanSpread;
      const dist = 104 + (idx % 2) * 18;
      ent.x = parent.x + Math.cos(a) * dist;
      ent.y = parent.y + Math.sin(a) * dist * 0.85;
    });
  }

  // 3. Deterministic force-relaxation (repulsion between entity nodes + clearance from doc hubs)
  const minEntityDist = 66;
  const minDocDist = 74;
  for (let iter = 0; iter < 48; iter++) {
    for (let i = 0; i < entityNodes.length; i++) {
      const a = entityNodes[i];
      let fx = 0;
      let fy = 0;

      // Entity-entity repulsion
      for (let j = 0; j < entityNodes.length; j++) {
        if (i === j) continue;
        const b = entityNodes[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dist = Math.hypot(dx, dy) || 0.5;
        if (dist < minEntityDist) {
          const push = ((minEntityDist - dist) / dist) * 0.55;
          fx += dx * push;
          fy += dy * push;
        }
      }

      // Clearance from doc hubs
      for (const d of docNodes) {
        const dx = a.x - d.x;
        const dy = a.y - d.y;
        const dist = Math.hypot(dx, dy) || 0.5;
        if (dist < minDocDist) {
          const push = ((minDocDist - dist) / dist) * 0.65;
          fx += dx * push;
          fy += dy * push;
        }
      }

      // Gentle spring toward connected doc centroid
      let tx = 0;
      let ty = 0;
      let cnt = 0;
      for (const docId of a.connectedDocIds) {
        const p = docPosMap.get(docId);
        if (p) {
          tx += p.x;
          ty += p.y;
          cnt++;
        }
      }
      if (cnt > 0) {
        tx /= cnt;
        ty /= cnt;
        fx += (tx - a.x) * 0.03;
        fy += (ty - a.y) * 0.03;
      }

      a.x = Math.max(66, Math.min(GRAPH_WIDTH - 66, a.x + fx));
      a.y = Math.max(42, Math.min(GRAPH_HEIGHT - 42, a.y + fy));
    }
  }

  for (const ent of entityNodes) {
    ent.x = Math.round(ent.x);
    ent.y = Math.round(ent.y);
  }
}

/**
 * Deterministically builds a multi-document Knowledge Graph from active corpus documents
 * and their indexed chunks, extracting high-signal domain entities, document hubs,
 * weighted cross-document edges, and verbatim chunk evidence excerpts.
 */
export function extractKnowledgeGraph(
  documents: CorpusDocument[],
  chunks: DocumentChunk[]
): KnowledgeGraphData {
  const start = performance.now();
  const enabledDocs = documents.filter((d) => d.enabled);
  const enabledDocIds = new Set(enabledDocs.map((d) => d.id));
  const activeChunks = chunks.filter((c) => enabledDocIds.has(c.docId));

  // Build entity accumulators
  interface EntityAccum {
    id: string;
    label: string;
    category: KnowledgeEntityCategory;
    docMentions: Map<string, number>;
    docCodes: Map<string, string>;
    chunkIds: Set<string>;
    excerpts: GraphEvidenceExcerpt[];
  }

  const accums = new Map<string, EntityAccum>();

  const registerRuleHit = (
    rule: { id: string; label: string; category: KnowledgeEntityCategory },
    chunk: DocumentChunk,
    matchText: string,
    startInChunk: number,
    endInChunk: number,
    matchCount: number
  ) => {
    let acc = accums.get(rule.id);
    if (!acc) {
      acc = {
        id: rule.id,
        label: rule.label,
        category: rule.category,
        docMentions: new Map(),
        docCodes: new Map(),
        chunkIds: new Set(),
        excerpts: [],
      };
      accums.set(rule.id, acc);
    }

    acc.docMentions.set(
      chunk.docId,
      (acc.docMentions.get(chunk.docId) ?? 0) + matchCount
    );
    acc.docCodes.set(chunk.docId, chunk.docCode);

    if (!acc.chunkIds.has(chunk.id)) {
      acc.chunkIds.add(chunk.id);
      acc.excerpts.push({
        chunkId: chunk.id,
        docId: chunk.docId,
        docCode: chunk.docCode,
        docTitle: chunk.docTitle,
        heading: chunk.heading,
        startOffset: chunk.startOffset,
        endOffset: chunk.endOffset,
        matchText,
        quote: extractContextualQuote(chunk.text, startInChunk, endInChunk),
      });
    }
  };

  // Scan every chunk for canonical & dynamic technical entities
  const chunkToEntities = new Map<string, string[]>();

  for (const chunk of activeChunks) {
    const matchedIds: string[] = [];

    for (const rule of CANONICAL_ENTITY_RULES) {
      const hit = findFirstMatchInFolded(chunk.text, rule.patterns);
      if (hit) {
        registerRuleHit(
          rule,
          chunk,
          hit.matchText,
          hit.startInChunk,
          hit.endInChunk,
          hit.matchCount
        );
        matchedIds.push(rule.id);
      }
    }

    for (const dyn of DYNAMIC_TECH_CANDIDATES) {
      const hit = findFirstMatchInFolded(chunk.text, [dyn.pattern]);
      if (hit) {
        registerRuleHit(
          dyn,
          chunk,
          hit.matchText,
          hit.startInChunk,
          hit.endInChunk,
          hit.matchCount
        );
        matchedIds.push(dyn.id);
      }
    }

    chunkToEntities.set(chunk.id, matchedIds);
  }

  // Also ensure any custom document without canonical matches gets its top heading/acronym extracted
  for (const doc of enabledDocs) {
    const docChunks = activeChunks.filter((c) => c.docId === doc.id);
    const hasAnyEntity = Array.from(accums.values()).some((a) =>
      a.docMentions.has(doc.id)
    );
    if (!hasAnyEntity && docChunks.length > 0) {
      const firstChunk = docChunks[0];
      const customId = `ent-custom-${doc.id}`;
      registerRuleHit(
        {
          id: customId,
          label: doc.code,
          category: doc.category === 'custom' ? 'architecture' : doc.category,
        },
        firstChunk,
        doc.title,
        0,
        Math.min(firstChunk.text.length, 48),
        1
      );
      const list = chunkToEntities.get(firstChunk.id) ?? [];
      list.push(customId);
      chunkToEntities.set(firstChunk.id, list);
    }
  }

  // Build entity-entity co-occurrence pairs across chunks
  const pairChunks = new Map<string, Set<string>>();
  for (const [chunkId, entIds] of chunkToEntities.entries()) {
    const unique = Array.from(new Set(entIds)).sort();
    for (let i = 0; i < unique.length; i++) {
      for (let j = i + 1; j < unique.length; j++) {
        const key = `${unique[i]}||${unique[j]}`;
        let set = pairChunks.get(key);
        if (!set) {
          set = new Set();
          pairChunks.set(key, set);
        }
        set.add(chunkId);
      }
    }
  }

  // Build co-occurrence adjacency list per entity
  const coOccurMap = new Map<string, Set<string>>();
  for (const [key] of pairChunks.entries()) {
    const [a, b] = key.split('||');
    if (!coOccurMap.has(a)) coOccurMap.set(a, new Set());
    if (!coOccurMap.has(b)) coOccurMap.set(b, new Set());
    coOccurMap.get(a)!.add(b);
    coOccurMap.get(b)!.add(a);
  }

  // Materialize entity nodes (sorted: cross-doc bridges first, then mention count desc)
  const entityNodes: GraphEntityNode[] = Array.from(accums.values())
    .map((acc) => {
      const connectedDocIds = Array.from(acc.docMentions.keys());
      const connectedDocCodes = connectedDocIds.map(
        (id) => acc.docCodes.get(id) ?? id
      );
      const mentionCount = Array.from(acc.docMentions.values()).reduce(
        (sum, n) => sum + n,
        0
      );
      return {
        id: acc.id,
        label: acc.label,
        category: acc.category,
        docCount: connectedDocIds.length,
        mentionCount,
        isCrossDoc: connectedDocIds.length >= 2,
        connectedDocIds,
        connectedDocCodes,
        coOccurringEntityIds: Array.from(coOccurMap.get(acc.id) ?? []),
        excerpts: acc.excerpts,
        x: 0,
        y: 0,
      };
    })
    .sort(
      (a, b) =>
        b.docCount - a.docCount ||
        b.mentionCount - a.mentionCount ||
        a.label.localeCompare(b.label)
    );

  // Materialize document hub nodes
  const documentNodes: GraphDocumentNode[] = enabledDocs.map((doc) => {
    let entityCount = 0;
    let mentionCount = 0;
    for (const acc of accums.values()) {
      const m = acc.docMentions.get(doc.id);
      if (m) {
        entityCount++;
        mentionCount += m;
      }
    }
    return {
      id: `doc-node::${doc.id}`,
      docId: doc.id,
      code: doc.code,
      title: doc.title,
      category: doc.category,
      entityCount,
      mentionCount,
      x: 0,
      y: 0,
    };
  });

  // Build weighted edges: doc-entity + entity-entity co-occurrence
  const edges: GraphEdge[] = [];
  for (const acc of accums.values()) {
    for (const [docId, weight] of acc.docMentions.entries()) {
      const docChunkIds = acc.excerpts
        .filter((ex) => ex.docId === docId)
        .map((ex) => ex.chunkId);
      edges.push({
        id: `edge::doc-node::${docId}::${acc.id}`,
        source: `doc-node::${docId}`,
        target: acc.id,
        kind: 'doc-entity',
        weight,
        sharedChunkIds: docChunkIds,
      });
    }
  }

  for (const [key, sharedSet] of pairChunks.entries()) {
    const [a, b] = key.split('||');
    edges.push({
      id: `edge::${a}::${b}`,
      source: a,
      target: b,
      kind: 'entity-entity',
      weight: sharedSet.size,
      sharedChunkIds: Array.from(sharedSet),
    });
  }

  computeDeterministicLayout(documentNodes, entityNodes);

  const latencyMs = Number((performance.now() - start).toFixed(2));
  return {
    documentNodes,
    entityNodes,
    edges,
    stats: {
      totalDocuments: documentNodes.length,
      totalEntities: entityNodes.length,
      crossDocEntities: entityNodes.filter((e) => e.isCrossDoc).length,
      totalEdges: edges.length,
      latencyMs,
    },
  };
}

export function filterKnowledgeGraph(
  graph: KnowledgeGraphData,
  options: {
    category?: KnowledgeEntityCategory | 'all';
    crossDocOnly?: boolean;
    search?: string;
  }
): KnowledgeGraphData {
  const category = options.category ?? 'all';
  const crossDocOnly = options.crossDocOnly ?? false;
  const needle = stripDiacritics((options.search ?? '').trim()).toLowerCase();

  const keptEntities = graph.entityNodes.filter((ent) => {
    if (category !== 'all' && ent.category !== category) return false;
    if (crossDocOnly && !ent.isCrossDoc) return false;
    if (needle) {
      const hay = stripDiacritics(
        `${ent.label} ${ent.connectedDocCodes.join(' ')} ${ent.excerpts.map((e) => e.quote).join(' ')}`
      ).toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    return true;
  });

  const keptEntityIds = new Set(keptEntities.map((e) => e.id));
  const keptEdges = graph.edges.filter((edge) => {
    if (edge.kind === 'doc-entity') {
      return keptEntityIds.has(edge.target);
    }
    return keptEntityIds.has(edge.source) && keptEntityIds.has(edge.target);
  });

  return {
    documentNodes: graph.documentNodes,
    entityNodes: keptEntities,
    edges: keptEdges,
    stats: {
      totalDocuments: graph.documentNodes.length,
      totalEntities: keptEntities.length,
      crossDocEntities: keptEntities.filter((e) => e.isCrossDoc).length,
      totalEdges: keptEdges.length,
      latencyMs: graph.stats.latencyMs,
    },
  };
}
