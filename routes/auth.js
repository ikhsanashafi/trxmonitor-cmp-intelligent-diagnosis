// d:\Kerja\trx-monitor\routes\auth.js
const express = require('express');
const router = express.Router();
const userService = require('../services/user_service');

router.get('/login', (req, res) => {
  res.render('auth/login', {
    title: 'Login - TRX Monitor',
    csrfToken: req.csrfToken(),
    error: null,
    cspNonce: res.locals.cspNonce
  });
});

router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    const user = await userService.getUserByUsername(username);

    if (!user || !(await userService.verifyPassword(password, user.password))) {
      return res.render('auth/login', {
        title: 'Login - TRX Monitor',
        csrfToken: req.csrfToken(),
        error: 'Username atau password salah.',
        cspNonce: res.locals.cspNonce
      });
    }

    // Mencegah Session Fixation: Regenerasi session ID setelah login sukses
    req.session.regenerate((err) => {
      if (err) {
        console.error("Session regeneration error:", err);
        return res.status(500).send("Login error.");
      }

      req.session.user = {
        id: user.id,
        username: user.username,
        full_name: user.full_name,
        role: user.role
      };

      let returnTo = req.session.returnTo || '/';
      if (returnTo.includes('favicon.ico')) {
        returnTo = '/';
      }
      delete req.session.returnTo;
      // Pastikan session disimpan sebelum redirect
      req.session.save((err) => {
        if (err) console.error("Session save error:", err);
        res.redirect(returnTo);
      });
    });
  } catch (err) {
    console.error(err);
    res.status(500).send("Terjadi kesalahan server.");
  }
});

router.get('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/auth/login');
  });
});

module.exports = router;
