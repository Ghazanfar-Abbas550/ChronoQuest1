const usernameInput = document.getElementById('username');
const passwordInput = document.getElementById('password');
const btnStart = document.getElementById('btnStart');
const startMessage = document.getElementById('start-message');

btnStart.addEventListener('click', async ()=>{
  const name = usernameInput.value.trim();
  const pass = passwordInput.value.trim();
  if(!name || !pass){ startMessage.textContent='Enter username & password'; return;}

  // check if user exists
  const res = await fetch('/api/user/check',{
    method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({name})
  });
  const data = await res.json();
  if(data.exists){
    // login
    const loginRes = await fetch('/api/user/login',{
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({name, password:pass})
    });
    const loginData = await loginRes.json();
    if(loginData.ok){ window.location='/main'; }
    else startMessage.textContent='Wrong password';
  } else {
    // register
    const regRes = await fetch('/api/user/register',{
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({name, password:pass})
    });
    const regData = await regRes.json();
    if(regData.ok){ window.location='/main'; }
    else startMessage.textContent=regData.error;
  }
});