// Simple client-side auth using localStorage
// Passwords are hashed with SHA-256 via Web Crypto API before storing.

async function hashPassword(password){
  const enc = new TextEncoder();
  const data = enc.encode(password);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2,'0')).join('');
}
function loadUsers(){
  try{ return JSON.parse(localStorage.getItem('users')||'{}'); }
  catch(e){ return {}; }
}

function saveUsers(users){ localStorage.setItem('users', JSON.stringify(users)); }

async function registerUser(email, displayName, password){
  const users = loadUsers();
  const key = email.toLowerCase();
  if(users[key]) return {ok:false, message:'An account with that email already exists.'};
  const pwHash = await hashPassword(password);
  users[key] = {displayName: displayName || email.split('@')[0], passwordHash: pwHash};
  saveUsers(users);
  localStorage.setItem('currentUser', key);
  return {ok:true};
}

async function loginUser(email, password){
  const users = loadUsers();
  const key = email.toLowerCase();
  const entry = users[key];
  if(!entry) return {ok:false, message:'No account found for that email.'};
  const pwHash = await hashPassword(password);
  if(pwHash !== entry.passwordHash) return {ok:false, message:'Incorrect password.'};
  localStorage.setItem('currentUser', key);
  return {ok:true};
}

function logoutUser(){
  localStorage.removeItem('currentUser');
}

function getCurrentUser(){
  const key = localStorage.getItem('currentUser');
  if(!key) return null;
  const users = loadUsers();
  return users[key] ? {email:key, displayName: users[key].displayName} : null;
}

// UI helpers
function showMessage(container, msg, isError){
  container.textContent = msg; container.style.color = isError ? '#a00' : '#080';
}

function closeModal(modal){
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden','true');
}
function openModal(modal){
  modal.classList.add('open');
  modal.setAttribute('aria-hidden','false');
  // focus first input for accessibility
  const first = modal.querySelector('input');
  first && first.focus();
}

function validateEmail(email){
  // simple RFC-ish check
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function passwordStrength(password){
  let score = 0;
  if(password.length >= 8) score++;
  if(/[A-Z]/.test(password)) score++;
  if(/[0-9]/.test(password)) score++;
  if(/[^A-Za-z0-9]/.test(password)) score++;
  // return 0-4
  let label = ['Too short','Weak','Okay','Good','Strong'][score];
  return {score,label};
}

function setSubmitState(form, enabled){
  const submit = form.querySelector('[type=submit]');
  if(submit) submit.disabled = !enabled;
}

function emailExists(email){
  if(!email) return false;
  const users = loadUsers();
  return !!users[email.toLowerCase()];
}

// Wire up DOM when page loads
window.addEventListener('DOMContentLoaded', () => {
  const signupBtn = document.getElementById('openSignup');
  const loginBtn = document.getElementById('openLogin');
  const logoutBtn = document.getElementById('btnLogout');
  const signupModal = document.getElementById('signupModal');
  const loginModal = document.getElementById('loginModal');
  const signupForm = document.getElementById('signupForm');
  const loginForm = document.getElementById('loginForm');
  const userInfo = document.getElementById('userInfo');
  const signupMsg = document.getElementById('signupMsg');
  const loginMsg = document.getElementById('loginMsg');

  function refreshUI(){
    const user = getCurrentUser();
    if(user){
      userInfo.innerHTML = `<div class="user-name">${escapeHtml(user.displayName)}</div><button id="btnLogoutInline" class="small">Log out</button>`;
      const out = document.getElementById('btnLogoutInline');
      out && out.addEventListener('click', ()=>{ logoutUser(); refreshUI(); });
      signupBtn && (signupBtn.style.display='none');
      loginBtn && (loginBtn.style.display='none');
    } else {
      userInfo.innerHTML = '';
      signupBtn && (signupBtn.style.display='inline-block');
      loginBtn && (loginBtn.style.display='inline-block');
    }
  }

  refreshUI();

  signupBtn && signupBtn.addEventListener('click', ()=> openModal(signupModal));
  loginBtn && loginBtn.addEventListener('click', ()=> openModal(loginModal));
  logoutBtn && logoutBtn.addEventListener('click', ()=>{ logoutUser(); refreshUI(); });

  // forms
  if(signupForm){
    const signupPassword = signupForm.elements['password'];
    const signupEmail = signupForm.elements['email'];
    const signupStrength = document.getElementById('signupStrength');
    // live validation
    // check password strength and email uniqueness live
    const signupEmailFeedback = document.getElementById('signupEmailFeedback');
    const updateSignupState = ()=>{
      const emailVal = signupEmail.value.trim();
      const passVal = signupPassword.value;
      const {score,label} = passwordStrength(passVal);
      signupStrength && (signupStrength.textContent = label);
      if(emailVal && !validateEmail(emailVal)){
        if(signupEmailFeedback) signupEmailFeedback.textContent = 'Invalid email format';
        setSubmitState(signupForm, false);
        return;
      }
      if(emailVal && emailExists(emailVal)){
        if(signupEmailFeedback) signupEmailFeedback.textContent = 'That email is already taken';
        setSubmitState(signupForm, false);
        return;
      }
      if(signupEmailFeedback) signupEmailFeedback.textContent = '';
      setSubmitState(signupForm, validateEmail(emailVal) && passVal.length>=8 && score>=2);
    };

    signupPassword && signupPassword.addEventListener('input', updateSignupState);
    signupEmail && signupEmail.addEventListener('input', updateSignupState);
    // also check on blur (useful if users paste email)
    signupEmail && signupEmail.addEventListener('blur', updateSignupState);
    // initialize
    updateSignupState();

    signupForm.addEventListener('submit', async (e)=>{
      e.preventDefault();
      signupMsg.textContent = '';
      const email = signupForm.elements['email'].value.trim();
      const name = signupForm.elements['name'].value.trim();
      const pass = signupForm.elements['password'].value;
      if(!validateEmail(email) || pass.length < 8){ showMessage(signupMsg,'Please provide a valid email and password (min 8 chars).',true); return; }
      const res = await registerUser(email, name, pass);
      if(!res.ok){ showMessage(signupMsg,res.message,true); return; }
      showMessage(signupMsg,'Account created — you are now signed in.');
      setTimeout(()=>{ closeModal(signupModal); refreshUI(); },900);
    });
  }

  if(loginForm){
    const loginEmail = loginForm.elements['email'];
    const loginPassword = loginForm.elements['password'];
    const loginStrength = document.getElementById('loginStrength');
    loginPassword && loginPassword.addEventListener('input', ()=>{
      const {label} = passwordStrength(loginPassword.value);
      loginStrength && (loginStrength.textContent = label);
      setSubmitState(loginForm, !!loginEmail.value && loginPassword.value.length>=6);
    });
    loginEmail && loginEmail.addEventListener('input', ()=> setSubmitState(loginForm, !!loginEmail.value && loginPassword.value.length>=6));

    loginForm.addEventListener('submit', async (e)=>{
      e.preventDefault();
      loginMsg.textContent = '';
      const email = loginForm.elements['email'].value.trim();
      const pass = loginForm.elements['password'].value;
      if(!validateEmail(email) || pass.length<6){ showMessage(loginMsg,'Please provide a valid email and password (min 6 chars)',true); return; }
      const res = await loginUser(email, pass);
      if(!res.ok){ showMessage(loginMsg,res.message,true); return; }
      showMessage(loginMsg,'Logged in successfully.');
      setTimeout(()=>{ closeModal(loginModal); refreshUI(); },600);
    });
  }

  // close when clicking outside or on close button
  document.querySelectorAll('.modal').forEach(mod=>{
    mod.addEventListener('click', (e)=>{ if(e.target === mod) closeModal(mod); });
    const close = mod.querySelector('.modal-close');
    close && close.addEventListener('click', ()=> closeModal(mod));
  });

  // password show/hide toggles
  document.querySelectorAll('.toggle-pw').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      const id = btn.getAttribute('data-target');
      const input = document.getElementById(id);
      if(!input) return;
      if(input.type === 'password'){ input.type = 'text'; btn.textContent = 'Hide'; }
      else { input.type = 'password'; btn.textContent = 'Show'; }
    });
  });
});
// tiny sanitizer for display
function escapeHtml(s){ return String(s).replace(/[&<>"']/g, c=>({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":"&#39;" })[c]); }
