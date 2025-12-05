/* main.js - Main game client with Leaflet */

const API_BASE = ''; // same origin

let GAME_STATE = {
  playerName: '',
  credits: 1000,
  energy: 1000,
  shards: {},
  countShards: 0,
  currentLocation: 'EFHK',
  fluxfire: 0,
  paradox: { active: false, coins: 0, startTime: 0 },
  badges_active: {},
  badges_used_session: {},
  lucky_until: 0,
  void_until: 0,
  jetstream_remaining: 0,
  fuel_to_make: '',
  required_flux: 0
};

const sidebar = document.getElementById('sidebar');
const airportInfo = document.getElementById('airport-info');
const btnTravel = document.getElementById('btnTravel');
const statusName = document.getElementById('player-name');
const statusCredits = document.getElementById('credits');
const statusRange = document.getElementById('range');
const statusShards = document.getElementById('shards');
const statusFluxfire = document.getElementById('fluxfire');
const modal = document.getElementById('modal');
const modalBody = document.getElementById('modal-body');
const modalClose = document.getElementById('modal-close');
const btnHowTo = document.getElementById('btnHowTo');
const btnBuyRange = document.getElementById('btnBuyRange');
const btnBuyCredits = document.getElementById('btnBuyCredits');
const btnBadges = document.getElementById('btnBadges');

let AIRPORTS = [];
let markers = {};
let visitedAirports = {};
let previousLocation = null;

// ================= Modal helpers =================
function showModal(html){
  modalBody.innerHTML = `<div style="padding:15px; max-width:400px;">${html}</div>`;
  modal.classList.remove('hidden');
}
function hideModal(){ modal.classList.add('hidden'); }
modalClose?.addEventListener('click', hideModal);

// ================= Status =================
function renderStatus(){
  statusName.textContent = `Name: ${GAME_STATE.playerName}`;
  statusCredits.textContent = `Credits: ${GAME_STATE.credits}`;
  statusRange.textContent = `Range: ${GAME_STATE.energy}`;
  statusShards.textContent = `Shards: ${GAME_STATE.countShards}/5`;
  statusFluxfire.textContent = `Fluxfire: ${GAME_STATE.fluxfire}`;
}

// ================= Load Airports =================
async function loadAirports(){
  try{
    AIRPORTS = await (await fetch('/api/main/airports')).json();
  } catch(e){ AIRPORTS = []; }
}

// ================= Leaflet Map =================
let map;
function initMap(){
  map = L.map('map-wrapper').setView([60,20],3);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{
    attribution:'&copy; OpenStreetMap contributors'
  }).addTo(map);

  AIRPORTS.forEach(a=>{
    const lat = a.lat || (Math.random()*40+50);
    const lon = a.lon || (Math.random()*40);
    const iconUrl = a.ICAO==='EFHK' ? '../static/img/starting-airport.png' : '../static/img/black-dot.png';
    const icon = L.icon({iconUrl, iconSize:[32,32], iconAnchor:[16,16]});
    const marker = L.marker([lat, lon], {icon}).addTo(map);
    marker.on('click',()=>openSidebar(a));
    markers[a.ICAO] = marker;
  });
}

// ================= Sidebar =================
function openSidebar(a){
  const distance = a.distance ?? a.distanceFromEFHK ?? 'N/A';
  airportInfo.innerHTML = `
    <p><strong>${a.ICAO} — ${a.name}</strong></p>
    <p><strong>Country:</strong> ${a.country}</p>
    <p><strong>Distance:</strong> ${distance} km</p>
  `;
  if(GAME_STATE.currentLocation===a.ICAO) btnTravel.style.display='none';
  else btnTravel.style.display='inline-block', btnTravel.onclick=()=>handleTravel(a);
  sidebar.classList.add('visible');
}

// Close sidebar if click outside
document.addEventListener('click', e=>{
  if(!sidebar.contains(e.target) && !e.target.classList.contains('leaflet-marker-icon')){
    sidebar.classList.remove('visible');
  }
});

// ================= Travel =================
async function handleTravel(a){
  const res = await fetch('/api/main/travel',{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ICAO:a.ICAO})
  });
  const data = await res.json();
  GAME_STATE = data.state;
  renderStatus();

  // Reset previous airport icon if not visited
  if(previousLocation && markers[previousLocation] && !visitedAirports[previousLocation]){
    markers[previousLocation].setIcon(L.icon({
      iconUrl:'../static/img/black-dot.png',
      iconSize:[32,32],
      iconAnchor:[16,16]
    }));
  }

  previousLocation = a.ICAO;

  // Update current airport icon if not EFHK
  if(a.ICAO!=='EFHK'){
    markers[a.ICAO].setIcon(L.icon({
      iconUrl:'../static/img/country-pin.png',
      iconSize:[32,32],
      iconAnchor:[16,16]
    }));
    visitedAirports[a.ICAO] = true;
  }

  // Show all events
  if(data.events && data.events.length>0){
    let html='';
    data.events.forEach(ev=>{
      if(ev.type==='shard') html+=`<p>✨ You found ChronoShard ${ev.shard}!</p><img src="../static/img/chronoshard${ev.shard}.png" style="max-width:80px;">`;
      if(ev.type==='fluxfire') html+=`<p>🔥 You found Fluxfire!</p><img src="../static/img/fluxfire.png" style="max-width:80px;">`;
      if(ev.type==='bandit') html+=`<p>💀 Lost ${ev.amount} credits to bandits.</p>`;
      if(ev.type==='credits') html+=`<p>💰 Gained ${ev.amount} credits.</p>`;
      if(ev.type==='range') html+=`<p>🔋 Gained ${ev.amount} range.</p>`;
      if(ev.type==='paradox') html+=`<p>⏳ Paradox Trap! Collect 3 coins to escape.</p>`;
      if(ev.type==='paradox_coin') html+=`<p>Collected paradox coin ${ev.coins}/3</p>`;
      if(ev.type==='paradox_escaped') html+=`<p>✅ Escaped Paradox Trap!</p>`;
      if(ev.type==='lose') html+=`<p>💀 You lost. Redirecting...</p>`;
      if(ev.type==='win') html+=`<p>🏆 You won! Fuel: ${ev.fuel}, Required Fluxfire: ${ev.required_flux}</p>`;
      if(ev.type==='efhk_requirements_not_met') html+=`<p>❌ Can't land on EFHK yet. Need 5 shards & ${ev.required_flux} fluxfire</p>`;
      if(ev.type==='nothing') html+=`<p>😐 Nothing happened at this airport.</p>`;
    });
    showModal(html);
  }

  // Paradox trap auto-lose if >2min
  if(GAME_STATE.paradox.active){
    if(!GAME_STATE.paradox.startTime) GAME_STATE.paradox.startTime = Date.now();
    setTimeout(()=>{
      const elapsed = Date.now() - GAME_STATE.paradox.startTime;
      if(GAME_STATE.paradox.active && elapsed >= 2*60*1000){
        GAME_STATE.paradox.active = false;
        showModal(`<p>⏳ You were stuck in the Paradox Trap too long and lost!</p>`);
        setTimeout(()=>window.location='/end',1500);
      }
    },1000);
  }

  // redirect to /end if win/lose
  if(data.win || data.lose) setTimeout(()=>window.location='/end',1500);
}

// ================= Buy Range =================
btnBuyRange?.addEventListener('click',()=>{
  const html = `
    <h3>Buy Range</h3>
    <p>1 Credit = 2 Range</p>
    <input type="number" id="rangeCredits" placeholder="Credits to spend" min="1">
    <div style="margin-top:10px;">
      <button id="buyRangeCancel">Cancel</button>
      <button id="buyRangeConfirm">Buy</button>
    </div>
  `;
  showModal(html);
  document.getElementById('buyRangeCancel').addEventListener('click',hideModal);
  document.getElementById('buyRangeConfirm').addEventListener('click',()=>{
    const val = parseInt(document.getElementById('rangeCredits').value);
    if(isNaN(val)||val<=0){ alert('Enter valid'); return;}
    if(val>GAME_STATE.credits){ alert('Not enough credits'); return;}
    GAME_STATE.credits -= val;
    GAME_STATE.energy += val*2;
    renderStatus();
    hideModal();
  });
});

// ================= Buy Credits =================
btnBuyCredits?.addEventListener('click', async ()=>{
  const html = `
    <h3>Buy Credits</h3>
    <p>Spend Fluxfire for Credits (1 Fluxfire = 10 Credits)</p>
    <input type="number" id="buyCreditsInput" placeholder="Fluxfire to spend" min="1">
    <div style="margin-top:10px;">
      <button id="buyCreditsCancel">Cancel</button>
      <button id="buyCreditsConfirm">Buy</button>
    </div>
  `;
  showModal(html);
  document.getElementById('buyCreditsCancel').addEventListener('click',hideModal);
  document.getElementById('buyCreditsConfirm').addEventListener('click', async ()=>{
    const val = parseInt(document.getElementById('buyCreditsInput').value);
    if(isNaN(val)||val<=0){alert('Enter valid'); return;}
    const res = await fetch('/api/buy/credits',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body: JSON.stringify({fluxfire: val})
    });
    const data = await res.json();
    if(data.ok){ GAME_STATE = data.state; renderStatus(); hideModal(); }
    else alert(data.error);
  });
});

// ================= Badges =================
btnBadges?.addEventListener('click', async ()=>{
  const res = await fetch('/api/user/badges');
  const data = await res.json();
  let html = '<h3>Badges</h3><ul>';
  data.playerBadges.forEach(b=>html+=`<li>${b}</li>`);
  html+='</ul>';
  showModal(html);
});

// ================= How to Play =================
btnHowTo?.addEventListener('click',()=>{
  showModal(`
    <h3>How to Play</h3>
    <ul>
      <li>Travel between airports to collect 5 ChronoShards.</li>
      <li>Collect Fluxfire to create fuel for EFHK.</li>
      <li>Each flight costs random range 20-200.</li>
      <li>Random events: ChronoShard, Fluxfire, Bandits, Credits, Range, Paradox trap, Nothing.</li>
      <li>Paradox trap: collect 3 coins to escape.</li>
      <li>Buy Range (1 Credit = 2 Range) and Buy Credits (Fluxfire -> Credits).</li>
      <li>Reach EFHK with 5 shards and enough fluxfire to win.</li>
    </ul>
  `);
});

// ================= Initialize =================
(async()=>{
  await loadAirports();
  initMap();
  renderStatus();

  // Show starting fuel/fluxfire requirement
  const fuelTypes = {Aetherite:[8,12],Lumorin:[14,18],Voltash:[5,8],Noxalite:[11,15],Inferno:[1,5]};
  const fuelKeys = Object.keys(fuelTypes);
  const chosenFuel = fuelKeys[Math.floor(Math.random()*fuelKeys.length)];
  const requiredFlux = Math.floor(Math.random()*(fuelTypes[chosenFuel][1]-fuelTypes[chosenFuel][0]+1)) + fuelTypes[chosenFuel][0];
  GAME_STATE.fuel_to_make = chosenFuel;
  GAME_STATE.required_flux = requiredFlux;
  showModal(`<p>🚀 You need to collect <strong>${requiredFlux}</strong> Fluxfire to make <strong>${chosenFuel}</strong> fuel!</p>`);
})();