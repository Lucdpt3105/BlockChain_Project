const assert = require("node:assert/strict");
const { test } = require("node:test");
const { groqReply } = require("../dist/modules/assistant/groq.js");

test("assistant calls Groq with and without matching documents, without citations", async (t) => {
  const requests = [];
  t.mock.method(global, "fetch", async (_url, options) => {
    requests.push(JSON.parse(options.body));
    return { ok: true, json: async () => ({ choices: [{ message: { content: "Câu trả lời mẫu." } }] }) };
  });
  for (const question of ["zqxvplm", "Phí sàn marketplace bao nhiêu?"]) {
    assert.deepEqual(await groqReply(question), { answer: "Câu trả lời mẫu.", citations: [] });
  }
  assert.equal(requests.length, 2);
  assert.match(requests[0].messages[1].content, /Không có tài liệu phù hợp/);
  assert.doesNotMatch(requests[1].messages[1].content, /Không có tài liệu phù hợp/);
});

test("sensitive messages do not call Groq", async (t) => {
  const fetch = t.mock.method(global, "fetch", async () => { throw new Error("Unexpected model call"); });
  const reply = await groqReply("Tôi gửi private key nhé?");
  assert.match(reply.answer, /không nên gửi/);
  assert.deepEqual(reply.citations, []);
  assert.equal(fetch.mock.callCount(), 0);
});
