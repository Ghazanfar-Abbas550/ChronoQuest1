const endTitle = document.getElementById('end-title');
const endMessage = document.getElementById('end-message');
const endBadges = document.getElementById('end-badges');
const btnRestart = document.getElementById('btnRestart');

// Load end info from localStorage
const END_STATE = JSON.parse(localStorage.getItem('endState')||'{}');

if(END_STATE.win){
  endTitle.textContent = '🎉 You Won!';
  endMessage.innerHTML = `<p>Collected all shards & fuel!</p><p>Credits: ${END_STATE.credits}, Range: ${END_STATE.range}</p>`;
} else {
  endTitle.textContent = '💀 You Lost';
  endMessage.innerHTML = `<p>Better luck next time!</p><p>Credits: ${END_STATE.credits}, Range: ${END_STATE.range}</p>`;
}

// Display badges
if(END_STATE.badges && END_STATE.badges.length>0){
  END_STATE.badges.forEach(b=>{
    const div = document.createElement('div');
    div.className='badge';
    div.textContent=b.name;
    div.title=b.desc;
    endBadges.appendChild(div);
  });
}

btnRestart.addEventListener('click', ()=>{
  window.location.href='/start';
});