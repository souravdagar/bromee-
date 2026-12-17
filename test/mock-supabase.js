// In-memory stand-in for supabase-js, used only for local UI tests.
(() => {
let D, tables, uid;
function init() {
  D = window.BROMEE_DATA;
  uid = "u-1";
  tables = {
    cities: D.cities, services: D.services, plans: D.plans.map(p => ({ ...p, is_active: true })), faqs: D.faqs,
    service_ratings: D.services.map(s => ({ service_id: s.id, avg_rating: 4.6, review_count: 3 })),
    profiles: [{ id: uid, full_name: "Test User", phone: "9999999999", role: window.__ROLE || "customer" }],
    addresses: [], leads: [{ id: "l1", type: "callback", name: "Ravi", phone: "9876543210", city: "Delhi", service: "Cook", message: "veg", handled: false, created_at: new Date().toISOString() }],
    workers: [{ id: "w1", full_name: "Sunita", phone: "9000000000", city_id: D.cities[0].id, skills: [D.services[0].id], languages: ["Hindi"], experience_years: 4, status: "applied", is_available: true, aadhaar_verified: false, police_verified: false, created_at: new Date().toISOString(), worker_documents: [{ id: "d1", doc_type: "aadhaar", file_path: "w1/aadhaar.jpg" }] }],
    worker_documents: [], reviews: [],
    bookings: [{ id: "b1", booking_no: "BRM26121001", status: "active", start_date: "2026-12-20", preferred_time: "Morning (9 am–12 pm)", booking_fee: 49, created_at: new Date().toISOString(), contact_name: "Test User", contact_phone: "9999999999", service_id: D.services[0].id, city_id: D.cities[0].id, worker_id: "w1",
      services: { name: D.services[0].name }, cities: { name: D.cities[0].name }, plans: { shift: "part_time", monthly_fee: 299 }, workers: { full_name: "Sunita", phone: "9000000000" }, addresses: { line1: "12 MG Road", area: "HSR", pincode: "560102" },
      booking_events: [{ status: "pending_payment", created_at: new Date().toISOString() }, { status: "confirmed", created_at: new Date().toISOString() }, { status: "worker_assigned", created_at: new Date().toISOString() }, { status: "active", created_at: new Date().toISOString() }], reviews: null }]
  };
  window.__calls = [];
}
  function q(table) {
    let rows = () => tables[table] || [], op = "select", payload = null, single = false, filters = [];
    const api = {
      select() { return api; }, order() { return api; }, limit() { return api; },
      eq(k, v) { filters.push(r => r[k] === v); return api; },
      insert(p) { op = "insert"; payload = p; return api; },
      update(p) { op = "update"; payload = p; return api; },
      single() { single = true; return api; }, maybeSingle() { single = true; return api; },
      then(res, rej) {
        window.__calls.push({ table, op, payload });
        let data;
        if (op === "insert") {
          const row = { id: "new-" + Math.random().toString(36).slice(2), booking_no: "BRM26121002", status: "pending_payment", booking_fee: payload.booking_fee, ...payload };
          (tables[table] ||= []).push(row); data = single ? row : [row];
        } else if (op === "update") {
          rows().filter(r => filters.every(f => f(r))).forEach(r => Object.assign(r, payload)); data = null;
        } else {
          const list = rows().filter(r => filters.every(f => f(r))); data = single ? list[0] || null : list;
        }
        return Promise.resolve({ data, error: null }).then(res, rej);
      }
    };
    return api;
  }
  window.supabase = { createClient: () => (init(), {
    from: q,
    rpc: async (fn) => { window.__calls.push({ rpc: fn }); return { data: { bookings_today: 3, bookings_open: 2, workers_pending: 1, workers_verified: 5, revenue_month: 1470, leads_new: 4 }, error: null }; },
    auth: {
      getSession: async () => ({ data: { session: window.__LOGGEDOUT ? null : { user: { id: uid, email: "test@example.com" } } } }),
      signInWithPassword: async () => ({ error: null }), signUp: async () => ({ data: { session: null }, error: null }),
      signOut: async () => ({}), onAuthStateChange: () => ({}), resetPasswordForEmail: async () => ({ error: null }), updateUser: async () => ({ error: null }),
      signInWithOAuth: async () => ({ error: { message: "provider disabled" } })
    },
    functions: { invoke: async (n, o) => { window.__calls.push({ fn: n, body: o.body }); return { data: null, error: { context: { json: async () => ({ error: "Payments not set up yet (missing Razorpay keys)" }) } } }; } },
    storage: { from: () => ({ upload: async (p) => { window.__calls.push({ upload: p }); return { data: {}, error: null }; }, createSignedUrl: async () => ({ data: { signedUrl: "about:blank" }, error: null }) }) }
  }) };
})();
