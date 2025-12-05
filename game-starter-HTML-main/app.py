# app.py
import os, json, random, time
from pathlib import Path
from flask import Flask, render_template, request, jsonify, session, redirect, url_for
from werkzeug.security import generate_password_hash, check_password_hash
from flask_cors import CORS

BASE = Path(__file__).parent
USERS_FILE = BASE / 'users.json'
AIRPORTS_FILE = BASE / 'airport-data.json'

app = Flask(__name__, template_folder="templates", static_folder="static")
CORS(app)
app.secret_key = os.environ.get('CHRONOSECRET', 'dev-secret-please-change')

# Load users
def load_users():
    if not USERS_FILE.exists():
        USERS_FILE.write_text('[]', encoding='utf-8')
    return json.loads(USERS_FILE.read_text(encoding='utf-8'))

def save_users(users):
    USERS_FILE.write_text(json.dumps(users, indent=2), encoding='utf-8')

def find_user(username):
    users = load_users()
    for u in users:
        if u['playerName'].lower() == username.lower():
            return u
    return None

# Load airports
with open(AIRPORTS_FILE, 'r', encoding='utf-8') as f:
    AIRPORTS = json.load(f)

# Helper: initialize session game state for user
def new_game_state(username):
    return {
        'playerName': username,
        'credits': 1000,
        'energy': 1000,
        'shards': {f'shard{i}': False for i in range(1,6)},
        'countShards': 0,
        'currentLocation': 'EFHK',
        'fluxfire': 0,
        'paradox': {'active': False, 'coins': 0, 'start_time': 0},
        'badges_active': {},
        'badges_used_session': {},
        'lucky_until': 0,
        'void_until': 0,
        'jetstream_remaining': 0
    }

# ---------- ROUTES ----------
@app.route('/')
def root():
    return redirect(url_for('start_page'))

@app.route('/start')
def start_page():
    return render_template('start.html')

@app.route('/main')
def main_page():
    if 'username' not in session:
        return redirect(url_for('start_page'))
    return render_template('main.html')

@app.route('/end')
def end_page():
    if 'username' not in session:
        return redirect(url_for('start_page'))
    return render_template('end.html')

# ---------- USER API ----------
@app.route('/api/user/check', methods=['POST'])
def api_user_check():
    data = request.get_json() or {}
    name = (data.get('name') or '').strip()
    if not name:
        return jsonify({'exists': False})
    user = find_user(name)
    return jsonify({'exists': bool(user)})

@app.route('/api/user/register', methods=['POST'])
def api_user_register():
    data = request.get_json() or {}
    name = (data.get('name') or '').strip()
    password = (data.get('password') or '').strip()
    if not name or not password:
        return jsonify({'ok': False, 'error': 'Name and password required'}), 400
    users = load_users()
    if find_user(name):
        return jsonify({'ok': False, 'error': 'User exists'}), 400
    user = {
        'playerName': name,
        'playerPasswordHash': generate_password_hash(password),
        'playerBadges': [],
        'playerLoseBadges': [],
        'playerHowManyWins': 0,
        'playerHowManyLoses': 0,
        'playerHowManyTimesPlayed': 0,
        'jetstream_uses': 0
    }
    users.append(user)
    save_users(users)
    session['username'] = name
    session['game_state'] = new_game_state(name)
    return jsonify({'ok': True, 'user': {'playerName': name}})

@app.route('/api/user/login', methods=['POST'])
def api_user_login():
    data = request.get_json() or {}
    name = (data.get('name') or '').strip()
    password = (data.get('password') or '').strip()
    user = find_user(name)
    if not user or not check_password_hash(user['playerPasswordHash'], password):
        return jsonify({'ok': False, 'error': 'Invalid username/password'}), 401
    session['username'] = user['playerName']
    gs = new_game_state(user['playerName'])
    gs['jetstream_remaining'] = user.get('jetstream_uses', 0)
    session['game_state'] = gs
    return jsonify({'ok': True, 'user': {
        'playerName': user['playerName'],
        'playerBadges': user.get('playerBadges', []),
        'playerHowManyWins': user.get('playerHowManyWins', 0),
        'playerHowManyLoses': user.get('playerHowManyLoses', 0),
        'playerHowManyTimesPlayed': user.get('playerHowManyTimesPlayed', 0),
        'jetstream_uses': user.get('jetstream_uses', 0)
    }})

@app.route('/api/user/logout', methods=['POST'])
def api_user_logout():
    session.pop('username', None)
    session.pop('game_state', None)
    return jsonify({'ok': True})

# ---------- MAIN APIs ----------
@app.route('/api/main/airports', methods=['GET'])
def api_airports():
    return jsonify(AIRPORTS)

@app.route('/api/main/state', methods=['GET'])
def api_state():
    if 'username' not in session:
        return jsonify({'error': 'not logged in'}), 401
    return jsonify({'state': session.get('game_state')})

@app.route('/api/main/update', methods=['POST'])
def api_update_state():
    if 'username' not in session:
        return jsonify({'error': 'not logged in'}), 401
    data = request.get_json() or {}
    state = data.get('state')
    if state:
        session['game_state'].update(state)
        session['game_state']['countShards'] = sum(1 for v in session['game_state']['shards'].values() if v)
    return jsonify({'state': session.get('game_state')})

@app.route('/api/buy/credits', methods=['POST'])
def api_buy_credits():
    if 'username' not in session:
        return jsonify({'error': 'not logged in'}), 401
    data = request.get_json() or {}
    spend = int(data.get('fluxfire', 0))
    if spend <= 0:
        return jsonify({'ok': False, 'error': 'invalid amount'}), 400
    gs = session['game_state']
    if gs['fluxfire'] < spend:
        return jsonify({'ok': False, 'error': 'not enough fluxfire'}), 400
    credits_gained = spend * 10
    gs['fluxfire'] -= spend
    gs['credits'] += credits_gained
    session['game_state'] = gs
    return jsonify({'ok': True, 'state': gs})

@app.route('/api/main/travel', methods=['POST'])
def api_travel():
    if 'username' not in session:
        return jsonify({'error': 'not logged in'}), 401
    data = request.get_json() or {}
    icao = data.get('ICAO')
    airport = next((a for a in AIRPORTS if a.get('ICAO')==icao or a.get('code')==icao), None)
    if not airport:
        return jsonify({'ok': False, 'error': 'airport not found'}), 404

    gs = session['game_state']

    # Deduct energy cost
    energy_cost = random.randint(20,200)
    if gs['energy'] < energy_cost:
        return jsonify({'events':[{'type':'not_enough_energy','required': energy_cost}], 'state': gs}), 200
    gs['energy'] = max(0, gs['energy'] - energy_cost)

    # Set current location
    previous_location = gs['currentLocation']
    gs['currentLocation'] = icao

    # ---------- Paradox timeout check ----------
    lose = False
    events = []
    if gs.get('paradox', {}).get('active', False):
        start_time = gs['paradox'].get('start_time', int(time.time()))
        if int(time.time()) - start_time > 120:
            gs['paradox']['active'] = False
            lose = True
            events.append({'type':'lose','reason':'paradox_timeout'})

    # ---------- EFHK win/lose logic ----------
    fuel_types = {
        'Aetherite': (8,12), 'Lumorin': (14,18), 'Voltash': (5,8),
        'Noxalite': (11,15), 'Inferno': (1,5)
    }
    fuel_choice = random.choice(list(fuel_types.keys()))
    required_flux = random.randint(fuel_types[fuel_choice][0], fuel_types[fuel_choice][1])

    # ---------- Only process normal events if not lost ----------
    if not lose:
        # Paradox trap
        if gs.get('paradox', {}).get('active', False):
            r = random.random()
            if r < 0.5:
                gs['paradox']['coins'] += 1
                events.append({'type':'paradox_coin','coins': gs['paradox']['coins']})
                if gs['paradox']['coins'] >= 3:
                    gs['paradox']['active'] = False
                    gs['paradox']['coins'] = 0
                    events.append({'type':'paradox_escaped'})
            else:
                loss = random.randint(20,150)
                gs['credits'] = max(0, gs['credits'] - loss)
                events.append({'type':'bandit','amount': loss})
        else:
            # Random event chances (updated)
            r = random.uniform(0,100)
            if r < 10:
                remaining = [i for i in range(1,6) if not gs['shards'].get(f'shard{i}', False)]
                if remaining:
                    s = random.choice(remaining)
                    gs['shards'][f'shard{s}'] = True
                    gs['countShards'] = sum(1 for v in gs['shards'].values() if v)
                    events.append({'type':'shard','shard': s})
                else:
                    events.append({'type':'nothing'})
            elif r < 28:
                gs['fluxfire'] += 1
                events.append({'type':'fluxfire','amount':1})
            elif r < 48:
                loss = random.randint(20,150)
                gs['credits'] = max(0, gs['credits'] - loss)
                events.append({'type':'bandit','amount': loss})
            elif r < 70:
                gain = random.randint(10,120)
                gs['credits'] += gain
                events.append({'type':'credits','amount': gain})
            elif r < 92:
                gain = random.randint(10,150)
                gs['energy'] += gain
                events.append({'type':'range','amount': gain})
            elif r < 97:
                gs['paradox']['active'] = True
                gs['paradox']['coins'] = 0
                gs['paradox']['start_time'] = int(time.time())
                events.append({'type':'paradox'})
            else:
                events.append({'type':'nothing'})

    gs['countShards'] = sum(1 for v in gs['shards'].values() if v)
    session['game_state'] = gs
    return jsonify({'events': events, 'state': gs, 'win': False, 'lose': lose})

@app.route('/api/user/badges', methods=['GET'])
def api_get_badges():
    if 'username' not in session:
        return jsonify({'error':'not logged in'}), 401
    user = find_user(session['username'])
    return jsonify({'playerBadges': user.get('playerBadges',[]),
                    'playerLoseBadges': user.get('playerLoseBadges',[]),
                    'jetstream_uses': user.get('jetstream_uses',0)})

# Run server
if __name__ == '__main__':
    app.run(port=5000, debug=True)