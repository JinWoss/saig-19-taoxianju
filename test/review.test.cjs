const test=require('node:test')
const assert=require('node:assert/strict')
const {classify,block,scrub,tableSource,textTable}=require('../runtime/shared.cjs')
const {douyin}=require('../runtime/connectors.cjs')
test('高星卫生投诉仍需优先核实',()=>{
  const got=classify(5,'面里发现头发')
  assert.equal(got.t,'bad')
  assert.ok(got.risk)
})
test('普通评价和无星级混合评价',()=>{
  assert.equal(classify(5,'酱香浓郁，会回购').t,'good')
  assert.equal(classify(0,'味道不错，有点油').t,'mid')
})
test('拦截诱导评价并隐藏号码',()=>{
  assert.ok(block('加微信返现'))
  assert.equal(block('谢谢您反馈，我们会核对出餐时间。'),'')
  assert(!scrub('电话 13800000000').includes('13800000000'))
})
test('表格多平台分流',()=>{
  const a=tableSource('test',textTable('平台,星级,评价内容\n抖音,5,好吃\n饿了么,2,太咸了','csv'))
  assert.deepEqual(a.out.map(r=>r.platform),['抖音','饿了么'])
})
test('模拟抖音分页响应，保留大整数编号并跳过已回复评价',async()=>{
  const mock=async url=>new Response(String(url).includes('client_token')?'{"data":{"access_token":"mock","expires_in":7200}}':'{"data":{"error_code":0,"comments":[{"comment_info":{"rate_id":999987654321000001,"rate_text":"不错","rate_score":5}},{"comment_info":{"has_merchant_reply":true,"rate_id":111,"rate_text":"已回"}}],"has_more":true,"cursor":"next"}}')
  const r=await douyin({clientKey:'test',clientSecret:'placeholder',accountId:'demo',poiId:'1234'},{},mock)
  assert.equal(r.rows.length,1)
  assert.equal(r.rows[0].id,'999987654321000001')
  assert.equal(r.next.page,'next')
})
