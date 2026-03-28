/**
 * ⚡ Pipeline Benchmark — Generated Backend
 * Measures generation speed, output size, memory usage.
 */

// This script benchmarks the generation pipeline.
// Run: node scripts/benchmark.js

const ITERATIONS = 50;
const WARMUP = 5;

export function runBenchmark(generateFn, spec) {
  const results = {
    iterations: ITERATIONS,
    times: [],
    fileCounts: [],
    totalSizes: [],
    memoryBefore: 0,
    memoryAfter: 0,
  };

  // Warmup
  for (let i = 0; i < WARMUP; i++) {
    generateFn(spec);
  }

  // Measure memory before
  if (typeof process !== 'undefined' && process.memoryUsage) {
    results.memoryBefore = process.memoryUsage().heapUsed;
  }

  // Run
  for (let i = 0; i < ITERATIONS; i++) {
    const start = performance.now();
    const files = generateFn(spec);
    const elapsed = performance.now() - start;

    results.times.push(elapsed);
    results.fileCounts.push(files.size);

    let totalSize = 0;
    for (const content of files.values()) totalSize += content.length;
    results.totalSizes.push(totalSize);
  }

  // Measure memory after
  if (typeof process !== 'undefined' && process.memoryUsage) {
    results.memoryAfter = process.memoryUsage().heapUsed;
  }

  return results;
}

export function analyzeBenchmark(results) {
  const times = results.times;
  const sorted = [...times].sort((a, b) => a - b);

  const avg = times.reduce((a, b) => a + b, 0) / times.length;
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  const p50 = sorted[Math.floor(sorted.length * 0.5)];
  const p95 = sorted[Math.floor(sorted.length * 0.95)];
  const p99 = sorted[Math.floor(sorted.length * 0.99)];

  const avgSize = results.totalSizes.reduce((a, b) => a + b, 0) / results.totalSizes.length;
  const avgFiles = results.fileCounts.reduce((a, b) => a + b, 0) / results.fileCounts.length;
  const memDelta = results.memoryAfter - results.memoryBefore;

  return {
    iterations: results.iterations,
    avgMs: avg.toFixed(2),
    minMs: min.toFixed(2),
    maxMs: max.toFixed(2),
    p50Ms: p50.toFixed(2),
    p95Ms: p95.toFixed(2),
    p99Ms: p99.toFixed(2),
    avgFiles: Math.round(avgFiles),
    avgSizeKB: (avgSize / 1024).toFixed(1),
    filesPerSec: (1000 / avg * avgFiles).toFixed(0),
    kbPerSec: (1000 / avg * avgSize / 1024).toFixed(0),
    memDeltaMB: (memDelta / 1024 / 1024).toFixed(2),
  };
}

export function benchmarkReport(analysis, specName) {
  let md = '# ⚡ Benchmark Report — ' + specName + '\n\n';
  md += '| Metric | Value |\n';
  md += '|--------|-------|\n';
  md += '| Iterations | ' + analysis.iterations + ' |\n';
  md += '| Avg generation | ' + analysis.avgMs + ' ms |\n';
  md += '| P50 | ' + analysis.p50Ms + ' ms |\n';
  md += '| P95 | ' + analysis.p95Ms + ' ms |\n';
  md += '| P99 | ' + analysis.p99Ms + ' ms |\n';
  md += '| Min | ' + analysis.minMs + ' ms |\n';
  md += '| Max | ' + analysis.maxMs + ' ms |\n';
  md += '| Files per run | ' + analysis.avgFiles + ' |\n';
  md += '| Output size | ' + analysis.avgSizeKB + ' KB |\n';
  md += '| Throughput | ' + analysis.filesPerSec + ' files/sec |\n';
  md += '| Output rate | ' + analysis.kbPerSec + ' KB/sec |\n';
  md += '| Memory delta | ' + analysis.memDeltaMB + ' MB |\n';
  return md;
}
