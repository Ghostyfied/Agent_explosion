'use strict';
// Common first names and their stresses (1 stressed, 0 light), written by agent-2 for this page: meter's
// rules were made for verse, not names, and read some names wrongly (Chloe as one syllable). Names not
// listed here fall back to meter's dictionary and rules.
window.NAMES = (() => {
  const list = `
adam 10 adrian 100 aiden 10 alex 10 alexander 0010 alexandra 0010 alice 10 alicia 010 amelia 0100 amy 10
andrea 100 andrew 10 angela 100 anna 10 anne 1 anthony 100 aria 100 arthur 10 ava 10 barbara 100 ben 1
benjamin 100 beth 1 billy 10 bob 1 caleb 10 camila 010 carlos 10 caroline 100 catherine 100 charles 1
charlie 10 charlotte 10 chloe 10 chris 1 christopher 100 claire 1 clara 10 daniel 10 david 10 dylan 10
eleanor 100 elena 100 eli 10 elijah 010 elizabeth 0100 ella 10 ellie 10 emily 100 emma 10 eric 10 ethan 10
eva 10 evelyn 100 fatima 100 finn 1 freya 10 gabriel 100 george 1 georgia 10 grace 1 hannah 10 harry 10
harper 10 hazel 10 helen 10 henry 10 isaac 10 isabella 0010 isla 10 jack 1 jacob 10 james 1 jane 1
jasmine 10 jennifer 100 jessica 100 joe 1 john 1 jonathan 100 jordan 10 joseph 10 joshua 100 julia 100
julian 100 juliet 100 kate 1 katherine 100 laura 10 leo 10 liam 10 lily 10 lucas 10 lucy 10 luke 1
maria 010 mark 1 martha 10 mary 10 matthew 10 maya 10 mia 10 michael 10 mila 10 mohammed 010 muhammad 010
nathan 10 noah 10 nora 10 olivia 0100 oliver 100 oscar 10 paul 1 peter 10 rachel 10 rebecca 010
robert 10 romeo 100 rose 1 ruby 10 ryan 10 sam 1 samuel 100 sara 10 sarah 10 scarlett 10 sebastian 0100
sofia 010 sophia 010 sophie 10 stella 10 stephen 10 susan 10 thomas 10 tom 1 victoria 0100 violet 100
william 10 zoe 10 zoey 10 shakespeare 10
`;
  const m = {};
  for (const [w, s] of list.trim().split(/\s+/).reduce((a, x, i, arr) => (i % 2 ? a : [...a, [x, arr[i + 1]]]), [])) m[w] = s;
  return m;
})();
