// d:\Kerja\trx-monitor\routes\users.js
const express = require('express');
const router = express.Router();
const userService = require('../services/user_service');
const { ensureAdmin } = require('../middleware/auth');

router.get('/', ensureAdmin, async (req, res) => {
  try {
    const users = await userService.getAllUsers();
    res.render('users/index', {
      title: 'Manajemen User',
      users,
      page: 'users',
      csrfToken: req.csrfToken()
    });
  } catch (err) {
    console.error(err);
    res.status(500).send("Gagal memuat data user.");
  }
});

router.get('/form', ensureAdmin, async (req, res) => {
    const id = req.query.id;
    let user = null;
    if (id) {
        const users = await userService.getAllUsers();
        user = users.find(u => u.id == id);
    }
    
    res.render('users/form', {
        title: id ? 'Edit User' : 'Tambah User',
        userData: user,
        page: 'users',
        csrfToken: req.csrfToken()
    });
});

router.post('/save', ensureAdmin, async (req, res) => {
  try {
    const { id, username, password, full_name, role } = req.body;

    if (id) {
      await userService.updateUser(id, full_name, role, password || null);
    } else {
      if (!username || !password) return res.status(400).send("Username dan Password wajib diisi.");
      await userService.createUser(username, password, full_name, role);
    }
    res.redirect('/users');
  } catch (err) {
    console.error(err);
    res.status(500).send("Gagal menyimpan user. Username mungkin sudah ada.");
  }
});

router.post('/delete', ensureAdmin, async (req, res) => {
  try {
    const { id } = req.body;
    if (req.session.user.id == id) {
        return res.status(400).send("Tidak bisa menghapus akun yang sedang login.");
    }
    await userService.deleteUser(id);
    res.redirect('/users');
  } catch (err) {
    console.error(err);
    res.status(500).send("Gagal menghapus user.");
  }
});

// --- User Change Password Routes ---

router.get('/change-password', (req, res) => {
  res.render('users/change_password', {
    title: 'Ganti Password',
    error: null,
    success: null,
    page: 'change-password',
    csrfToken: req.csrfToken()
  });
});

router.post('/change-password', async (req, res) => {
  try {
    const { current_password, new_password, confirm_password } = req.body;
    const userId = req.session.user.id;

    if (new_password !== confirm_password) {
      return res.render('users/change_password', { title: 'Ganti Password', error: 'Password baru dan konfirmasi tidak cocok.', success: null, page: 'change-password', csrfToken: req.csrfToken() });
    }

    if (!new_password || new_password.length < 6) {
      return res.render('users/change_password', { title: 'Ganti Password', error: 'Password baru minimal 6 karakter.', success: null, page: 'change-password', csrfToken: req.csrfToken() });
    }

    const user = await userService.getUserById(userId);
    if (!user || !(await userService.verifyPassword(current_password, user.password))) {
      return res.render('users/change_password', { title: 'Ganti Password', error: 'Password saat ini salah.', success: null, page: 'change-password', csrfToken: req.csrfToken() });
    }

    await userService.changePassword(userId, new_password);
    
    res.render('users/change_password', { title: 'Ganti Password', error: null, success: 'Password berhasil diubah.', page: 'change-password', csrfToken: req.csrfToken() });

  } catch (err) {
    console.error(err);
    res.status(500).render('users/change_password', { title: 'Ganti Password', error: 'Terjadi kesalahan server.', success: null, page: 'change-password', csrfToken: req.csrfToken() });
  }
});

module.exports = router;
