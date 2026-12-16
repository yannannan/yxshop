import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { visitorLoader } from './helpers/site-visitor-fixture.mjs';

const elements = node => React.isValidElement(node) ? [node,...React.Children.toArray(node.props.children).flatMap(elements)] : [];
const tick = () => new Promise(resolve => setImmediate(resolve));
function host({ registered = false, deferred = false, missingStatus = false, locale = 'zh-CN', context = 'account' } = {}) {
  const slots = [], requests = [], pending = []; let cursor = 0, notifications = 0, successes = 0;
  const react = { ...React, useState(initial) { const index = cursor++; if (!(index in slots)) slots[index] = typeof initial === 'function' ? initial() : initial; return [slots[index], value => { slots[index] = typeof value === 'function' ? value(slots[index]) : value; }]; }, useRef(initial) { return slots[cursor++] ??= { current:initial }; }, useId:() => 'login', useEffect() {} };
  const Component = visitorLoader({ react,'./language-provider':{ useI18n:() => ({ locale,t:value => value }) },'../lib/account-client':{ notifyAccountChanged() { notifications++; } } }, { async fetch(url, options) {
    requests.push({ url,options,body:JSON.parse(options.body) });
    if (url.endsWith('verify')) return Response.json({ ok:true });
    if (deferred) return new Promise(resolve => pending.push(resolve));
    return Response.json({ ok:true,...(missingStatus ? {} : { registered }),demoCode:'123456' });
  } })('components/account-sign-in-dialog.tsx').AccountSignInDialog;
  const render = () => { cursor = 0; return Component({ context,onClose() {},onSuccess() { successes++; } }); };
  const input = name => elements(render()).find(node => node.type === 'input' && node.props.name === name);
  const send = () => elements(render()).find(node => node.type === 'button' && node.props.type === 'button' && node.props.disabled !== undefined).props.onClick();
  const submit = () => elements(render()).find(node => node.type === 'form').props.onSubmit({ preventDefault() {} });
  return { render,input,send,submit,requests,pending,counts:() => ({ notifications,successes }) };
}

test('个人中心登录发送验证码后按注册状态显示邮箱，位置在验证码下面，老用户不提交邮箱', async () => {
  for (const locale of ['zh-CN','en']) for (const registered of [false,true]) {
    const f = host({ registered,locale }); assert.equal(f.input('email'),undefined);
    f.input('phone').props.onChange({ target:{ value:'13800000000' } }); f.send(); await tick();
    assert.equal(Boolean(f.input('email')),!registered);
    if (!registered) {
      assert.equal(f.input('email').props.required,true); assert.equal(f.input('email').props.maxLength,254);
      const fields = elements(f.render()).filter(node => node.type === 'input').map(node => node.props.name); assert.ok(fields.indexOf('email') > fields.indexOf('code'));
      f.submit(); await tick(); assert.equal(f.requests.length,1);
      f.input('email').props.onChange({ target:{ value:'  new@example.com  ' } });
    }
    f.submit(); await tick();
    assert.equal(f.requests.at(-1).body.phone,'13800000000'); assert.equal(f.requests.at(-1).body.code,'123456');
    assert.equal('email' in f.requests.at(-1).body,!registered);
    if (!registered) assert.equal(f.requests.at(-1).body.email,'new@example.com');
    assert.deepEqual(f.counts(),{ notifications:1,successes:1 });
  }
});

test('切换手机号清空注册状态与邮箱，迟到的旧验证码请求不能覆盖新手机号', async () => {
  const f = host({ deferred:true });
  f.input('phone').props.onChange({ target:{ value:'13800000000' } }); f.send();
  f.input('phone').props.onChange({ target:{ value:'13900000000' } }); assert.equal(f.requests[0].options.signal.aborted,true);
  f.pending[0](Response.json({ ok:true,registered:false,demoCode:'123456' })); await tick();
  assert.equal(f.input('email'),undefined); assert.equal(f.input('code').props.value,'');
  f.send(); f.pending[1](Response.json({ ok:true,registered:false,demoCode:'234567' })); await tick();
  f.input('email').props.onChange({ target:{ value:'new@example.com' } });
  f.input('phone').props.onChange({ target:{ value:'13700000000' } }); assert.equal(f.input('email'),undefined); assert.equal(f.input('code').props.value,'');
});

test('导航登录使用通用登录注册文案，验证码验证后通知刷新账户并关闭，不指定跳转目标', async () => {
  for (const registered of [false,true]) {
    const f = host({ registered,context:'site' });
    assert.ok(elements(f.render()).some(node => node.props.className === 'modal-sub' && node.props.children === '获取验证码后自动识别登录或注册'));
    f.input('phone').props.onChange({ target:{ value:'13800000000' } }); f.send(); await tick();
    const submitButton = elements(f.render()).find(node => node.props.type === 'submit');
    assert.equal(React.Children.toArray(submitButton.props.children)[0], registered ? '验证并登录' : '注册并继续');
    if (!registered) f.input('email').props.onChange({ target:{ value:'new@example.com' } });
    f.submit(); await tick(); assert.deepEqual(f.counts(),{ notifications:1,successes:1 });
  }
});

test('验证码响应缺少注册状态时不假定新用户，不显示邮箱或允许提交', async () => {
  const f = host({ missingStatus:true }); f.input('phone').props.onChange({ target:{ value:'13800000000' } }); f.send(); await tick();
  assert.equal(f.input('email'),undefined); assert.ok(elements(f.render()).some(node => node.props.role === 'alert'));
  assert.equal(elements(f.render()).find(node => node.props.type === 'submit').props.disabled,true);
});

test('个人中心的登录入口在本页打开统一弹窗并使用个人中心文案', () => {
  const slots = []; let cursor = 0;
  const react = { ...React,useState(initial) { const index = cursor++; if (!(index in slots)) slots[index] = initial; return [slots[index],value => { slots[index] = value; }]; } };
  const Dialog = () => null;
  const Shell = visitorLoader({ react,'@/components/language-provider':{ useI18n:() => ({ t:value => value }) },'../lib/account-client':{ useAccount:() => ({ account:{ authenticated:false },loading:false }),refreshAccount() {} },'./account-menu':{ accountIcons:new Proxy({}, { get:() => () => null }) },'./account-sign-in-dialog':{ AccountSignInDialog:Dialog } })('components/account-shell.tsx').AccountShell;
  const render = () => { cursor = 0; return Shell({ section:'profile',children:'profile' }); };
  const link = elements(render()).find(node => node.type === 'a' && node.props.className === 'account-primary'); let prevented = false;
  link.props.onClick({ ctrlKey:true,preventDefault() { throw Error('Modified click must keep the fallback login link'); } });
  assert.ok(!elements(render()).some(node => node.type === Dialog));
  link.props.onClick({ preventDefault() { prevented = true; } }); assert.equal(prevented,true);
  const dialog = elements(render()).find(node => node.type === Dialog); assert.equal(dialog.props.context,'account');
  dialog.props.onSuccess(); assert.ok(!elements(render()).some(node => node.type === Dialog));
});
