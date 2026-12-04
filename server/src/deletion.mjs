// Public account deletion resource for Google Play. Authentication stays in memory.
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function deletionPage(config,language='en'){
 const ko=language==='ko';
 const copy=ko?{
 title:'ClariBuddy 계정 및 데이터 삭제',intro:'앱을 설치하지 않아도 아이디와 비밀번호로 계정과 관련 서버 데이터를 삭제할 수 있습니다.',
 details:'계정, 진도 백업, 세션, 동의, 문의, 신고와 차단 기록을 운영 DB에서 즉시 삭제합니다. 복구용 백업 사본은 최대 30일 후 만료하며 삭제한 계정을 복구해 사용하지 않습니다. 기기에 저장된 진도는 이 웹 요청으로 지워지지 않습니다. 앱의 계정 및 데이터에서 기기 데이터를 지우거나 앱을 삭제하십시오.',
 id:'아이디',password:'비밀번호',confirm:'계정과 서버 데이터를 영구 삭제하며 되돌릴 수 없음을 확인했습니다.',button:'계정과 서버 데이터 삭제',working:'처리 중…',done:'계정과 관련 서버 데이터가 삭제되었습니다.',failed:'요청을 처리하지 못했습니다. 입력 내용을 확인하거나 잠시 후 다시 시도하십시오.',
 help:'비밀번호를 잊었다면 앱의 계정 복구에서 저장한 복구키를 사용하십시오. 비밀번호와 복구키가 모두 없으면 아래 지원 연락처로 소유권 확인 절차를 문의하십시오. 비밀번호나 복구키를 이메일로 보내지 마십시오.',
 privacy:'개인정보처리방침',contact:'운영자 및 개인정보 문의',
 }:{title:'Delete your ClariBuddy account and data',intro:'Delete your account and associated server data with your account ID and password, without installing the app.',details:'This immediately deletes your account, backed-up progress, sessions, consents, support requests, reports and blocks from the live database. Recovery backups expire within 30 days and deleted accounts must not be restored. This web request does not erase data stored on your device. Use Account and data in the app to erase device data, or uninstall the app.',id:'Account ID',password:'Password',confirm:'I understand that account and server data deletion is permanent and cannot be undone.',button:'Delete account and server data',working:'Working…',done:'Your account and associated server data have been deleted.',failed:'Unable to complete this request. Check your details or try again later.',help:'Forgot your password? Use the saved recovery key in Recover account in the app. If you have lost both, contact support below for ownership verification. Never email a password or recovery key.',privacy:'Privacy policy',contact:'Operator and privacy contact'};
 return `<!doctype html><html lang="${ko?'ko':'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${copy.title}</title><style>body{font:17px/1.6 system-ui;max-width:720px;margin:36px auto;padding:0 20px;color:#18213a}label{display:block;margin:18px 0}input:not([type=checkbox]){display:block;width:100%;box-sizing:border-box;font:inherit;padding:12px}button{font:inherit;padding:14px;background:#9e1933;color:white;border:0;border-radius:8px}button:disabled{opacity:.5}a{color:#2459a9}#result{white-space:pre-wrap}</style></head><body><main><nav><a href="/delete-account">English</a> | <a href="/delete-account/ko">한국어</a> | <a href="/privacy${ko?'/ko':''}">${copy.privacy}</a></nav><h1>${copy.title}</h1><p>${copy.intro}</p><p>${copy.details}</p><form id="deletion"><label>${copy.id}<input id="username" name="username" autocomplete="username" required maxlength="32" autocapitalize="none" spellcheck="false"></label><label>${copy.password}<input id="password" type="password" name="password" autocomplete="current-password" required></label><label><input id="confirmed" type="checkbox" required> ${copy.confirm}</label><button id="submit" type="submit">${copy.button}</button></form><p id="result" role="status" aria-live="polite"></p><p>${copy.help}</p><p>${copy.contact}: ${escape(config.operator)} / ${escape(config.supportEmail)}</p></main><script>
const form=document.getElementById('deletion'),button=document.getElementById('submit'),status=document.getElementById('result');
form.addEventListener('submit',async event=>{
 event.preventDefault();if(!form.reportValidity())return;
 button.disabled=true;status.textContent=${JSON.stringify(copy.working)};
 let token=null;const password=document.getElementById('password').value;
 try{
  const auth=await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:document.getElementById('username').value,password}),cache:'no-store'});
  const session=await auth.json();if(!auth.ok)throw Error('auth');token=session.token;
  const deleted=await fetch('/api/account',{method:'DELETE',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({password}),cache:'no-store'});
  if(!deleted.ok)throw Error('delete');token=null;form.reset();form.hidden=true;status.textContent=${JSON.stringify(copy.done)};
 }catch{status.textContent=${JSON.stringify(copy.failed)};}
 finally{if(token)await fetch('/api/auth/logout',{method:'POST',headers:{Authorization:'Bearer '+token}}).catch(()=>{});document.getElementById('password').value='';button.disabled=false;}
});</script></body></html>`;
}
