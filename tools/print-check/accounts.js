// The pretend Supabase's accounts: signing in and out, new accounts, and links for choosing
// a new password. Everyone's password is "sample".

const encode = (part) => btoa(JSON.stringify(part)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const FAR_AWAY = 4102444800; // the year 2100, so nothing runs out while someone is testing

export function createAccounts(users) {
  const people = Object.values(users).map((user) => ({
    aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, identities: [{}], created_at: '2025-01-01T00:00:00Z', ...user,
  }));
  const passwords = new Map(people.map((person) => [person.id, 'sample']));
  const ended = new Set(); // people whose sign-in was ended on the server
  const byId = (id) => people.find((person) => person.id === id);
  const byEmail = (email) => people.find((person) => person.email === String(email).toLowerCase());
  const settings = { confirm: false }; // true: a new account has to confirm its email address first

  const sessionFor = (person) => ({
    access_token: `${encode({ alg: 'none', typ: 'JWT' })}.${encode({ sub: person.id, exp: FAR_AWAY })}.c2FtcGxl`, token_type: 'bearer',
    expires_in: 3600, expires_at: FAR_AWAY, refresh_token: `sample-${person.id}`, user: person,
  });
  const refuse = (status, code, msg) => [{ code, error_code: code, msg }, status];
  // Who sends a request, going by the sign-in that comes with it.
  const who = (request) => {
    const token = (request.headers.get('authorization') || '').split('.')[1];
    return token && byId(JSON.parse(atob(token.replace(/-/g, '+').replace(/_/g, '/'))).sub);
  };

  // What the server answers, as [body, status].
  function answer(request, url, body) {
    const path = `${request.method} ${url.pathname.replace('/auth/v1', '')}`;
    const asking = who(request);

    if (path === 'POST /token' && url.searchParams.get('grant_type') === 'refresh_token') {
      const person = byId(body.refresh_token.replace('sample-', ''));
      return person && !ended.has(person.id) ? [sessionFor(person)] : refuse(400, 'refresh_token_not_found', 'Invalid Refresh Token');
    }
    if (path === 'POST /token') {
      const person = byEmail(body.email);
      if (!person || passwords.get(person.id) !== body.password) return refuse(400, 'invalid_credentials', 'Invalid login credentials');
      ended.delete(person.id);
      person.last_sign_in_at = new Date().toISOString();
      return [sessionFor(person)];
    }
    if (path === 'POST /logout') return [null, 204];
    if (path === 'POST /signup') {
      if (byEmail(body.email)) return refuse(422, 'user_already_exists', 'User already registered');
      const person = { ...people[0], id: crypto.randomUUID(), email: body.email.toLowerCase(), user_metadata: body.data || {} };
      people.push(person);
      passwords.set(person.id, body.password);
      return [settings.confirm ? person : sessionFor(person)];
    }
    if (path === 'POST /verify') {
      const person = people.find((one) => one.link && one.link === body.token_hash);
      if (!person) return refuse(403, 'otp_expired', 'Email link is invalid or has expired');
      person.link = null;
      return [sessionFor(person)];
    }
    if (path === 'POST /admin/generate_link') {
      const person = byEmail(body.email);
      if (!person) return refuse(404, 'user_not_found', 'User with this email not found');
      person.link = `link-${crypto.randomUUID()}`;
      person.recovery_sent_at = new Date().toISOString();
      return [{ ...person, action_link: '', email_otp: '', hashed_token: person.link, redirect_to: location.origin, verification_type: body.type }];
    }
    // What only the server may do: make a sign-in for someone else, and change or remove it.
    if (path === 'POST /admin/users') {
      if (byEmail(body.email)) return refuse(422, 'email_exists', 'A user with this email address has already been registered');
      const person = { ...people[0], id: crypto.randomUUID(), email: body.email.toLowerCase(), user_metadata: body.user_metadata || {}, last_sign_in_at: null };
      people.push(person);
      passwords.set(person.id, body.password);
      return [person];
    }
    if (path.startsWith('PUT /admin/users/')) {
      const person = byId(path.split('/').pop());
      if (!person) return refuse(404, 'user_not_found', 'User not found');
      if (body.email && byEmail(body.email) && byEmail(body.email) !== person) return refuse(422, 'email_exists', 'A user with this email address has already been registered');
      if (body.email) person.email = body.email.toLowerCase();
      if (body.password) passwords.set(person.id, body.password);
      return [person];
    }
    if (path.startsWith('DELETE /admin/users/')) {
      people.splice(people.indexOf(byId(path.split('/').pop())), 1);
      return [{}];
    }
    if (path.startsWith('GET /admin/users/')) {
      const person = byId(path.split('/').pop());
      return person ? [person] : refuse(404, 'user_not_found', 'User not found');
    }
    if (path === 'GET /user' || path === 'PUT /user') {
      if (!asking || ended.has(asking.id)) return refuse(403, 'session_not_found', 'Session from session_id claim in JWT does not exist');
      if (body?.password) {
        if (passwords.get(asking.id) === body.password) return refuse(422, 'same_password', 'New password should be different from the old password.');
        passwords.set(asking.id, body.password);
      }
      return [asking];
    }
    return null;
  }

  return { answer, who, sessionFor, settings, byEmail, byId, end: (email) => ended.add(byEmail(email).id) };
}
