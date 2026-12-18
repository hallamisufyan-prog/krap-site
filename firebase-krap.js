/* KRAP — raccord entre le site public et la base Firebase (Firestore, région europe-west9 Paris).
   Ce fichier n'est chargé que sur le site hébergé hors de Claude. Il fournit à KRAP le même « window.claude »
   que dans Claude, mais branché sur Firebase : la page krap.html n'a donc presque pas à changer.
     - use("db")   → la base partagée (places signalées, lotus…)
     - use("user") → un identifiant anonyme, créé automatiquement (aucune inscription)
     - use("tts"), use("sample") → absents ici : voix du téléphone, pas de floutage par Claude (photos désactivées)
   « ?demo » à la fin de l'adresse : KRAP ignore Firebase et tourne en mode démo (places d'exemple, rien de partagé).
   La configuration ci-dessous n'est pas un secret : elle indique seulement où se trouve la base.
   Ce sont les règles de sécurité Firestore (outils-carte/firestore.rules) qui protègent les données. */
(function () {
  if (/[?&]demo\b/.test(location.search) || !window.firebase) return;
  var config = {
    apiKey: "AIzaSyDNA3K7zj6YfrK3lvz8RSJKPfwRNXAQU-s",
    authDomain: "krap-a2f1b.firebaseapp.com",
    projectId: "krap-a2f1b",
    storageBucket: "krap-a2f1b.firebasestorage.app",
    messagingSenderId: "616790860807",
    appId: "1:616790860807:web:adbb0907a87621fcdc36a2"
  };
  var auth, fs;
  try { firebase.initializeApp(config); auth = firebase.auth(); fs = firebase.firestore(); } catch (e) { return; }
  window.KRAP_SITE = true;

  /* Connexion anonyme : le téléphone garde le même identifiant d'une visite à l'autre. */
  var ready = new Promise(function (resolve) {
    var done = false, finish = function (uid) { if (!done) { done = true; resolve(uid); } };
    auth.onAuthStateChanged(function (u) { if (u) finish(u.uid); });
    auth.signInAnonymously().catch(function () { finish(null); });
    setTimeout(function () { finish(null); }, 8000);   // pas de réseau : KRAP passera en mode démo
  });

  /* Dans Claude, « update » fusionne les sous-objets (ex. heading.{moi}) ; dans Firestore il les remplacerait.
     On le traduit donc par un « set » avec fusion, qui se comporte de la même façon. */
  var wrapDoc = function (ref) {
    return {
      set: function (data) { return ref.set(data); },
      update: function (data) { return ref.set(data, { merge: true }); },
      get: function () { return ref.get(); },
      onSnapshot: function (ok, err) { return ref.onSnapshot(ok, err); }
    };
  };
  var wrapQuery = function (q) {
    return {
      limit: function (n) { return wrapQuery(q.limit(n)); },
      get: function () { return q.get(); },
      onSnapshot: function (ok, err) { return q.onSnapshot(ok, err); }
    };
  };
  var WEEK = 7 * 24 * 3600 * 1000;
  var db = {
    collection: function (name) {
      var col = fs.collection(name);
      /* places : on ne lit que celles des 7 derniers jours, pour ne pas relire tout l'historique à chaque ouverture */
      var q = wrapQuery(name === "spots2" ? col.where("reportedAt", ">", Date.now() - WEEK) : col);
      q.doc = function (id) { return wrapDoc(col.doc(id)); };
      return q;
    },
    doc: function (path) { return wrapDoc(fs.doc(path)); }
  };

  window.claude = {
    use: function (name) {
      return ready.then(function (uid) {
        if (!uid) return null;
        if (name === "db") return db;
        if (name === "user") return { id: function () { return Promise.resolve(uid); }, can: function () { return Promise.resolve(true); } };
        return null;
      });
    }
  };
})();
