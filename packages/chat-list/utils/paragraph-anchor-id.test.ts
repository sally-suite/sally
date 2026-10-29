/**
 * Run: npx tsx packages/chat-list/utils/paragraph-anchor-id.test.ts
 */
import assert from 'node:assert/strict';
import {
    parseParagraphAnchor,
    formatParagraphAnchorPrefix,
    paragraphAnchorLeaseKey,
    parseStableIdFromReadPrefix,
    normalizeStableIdToken,
} from './paragraph-anchor-id';

function testParse(): void {
    assert.deepEqual(parseParagraphAnchor('§5'), { kind: 'index', index: 5 });
    assert.equal(parseParagraphAnchor('@2a3f8912').kind, 'stable');
    assert.equal(parseParagraphAnchor('@2a3f8912').stableId, '2a3f8912');
    assert.equal(parseParagraphAnchor('@920').kind, 'stable');
    assert.equal(parseParagraphAnchor('@920').stableId, '920');
    const both = parseParagraphAnchor('§5/@2A3F8912');
    assert.equal(both.kind, 'both');
    assert.equal(both.index, 5);
    assert.equal(both.stableId, '2a3f8912');
    assert.deepEqual(parseParagraphAnchor('§0'), { kind: 'special', special: 'start' });
}

function testFormat(): void {
    assert.equal(formatParagraphAnchorPrefix(5, '2A3F8912'), '§5|@2A3F8912|');
    assert.equal(formatParagraphAnchorPrefix(3, '920'), '§3|@920|');
    assert.equal(formatParagraphAnchorPrefix(1, null), '§1|');
}

function testLease(): void {
    assert.equal(paragraphAnchorLeaseKey('@920'), '@920');
    assert.equal(paragraphAnchorLeaseKey('§3'), '§3');
}

function testReadPrefix(): void {
    const p = parseStableIdFromReadPrefix('§5|@2A3F8912|');
    assert.equal(p.displayIndex, 5);
    assert.equal(p.stableId, '2a3f8912');
    assert.equal(normalizeStableIdToken('ABC'), 'abc');
}

async function main(): Promise<void> {
    testParse();
    testFormat();
    testLease();
    testReadPrefix();
    console.log('paragraph-anchor-id.test.ts: ok');
}

main().catch((e) => {
    console.error(e);
    process.exit(1);
});
