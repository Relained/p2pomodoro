function startUserSession(req, res, next, account, authEpoch) {
  if (authEpoch !== req.app.locals.authEpoch) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  req.session.regenerate((error) => {
    if (error) return next(error);
    const user = { id: Number(account.id), email: account.email, username: account.username };
    req.session.userId = user.id;
    req.session.email = user.email;
    req.session.username = user.username;
    req.session.authEpoch = authEpoch;
    req.session.save((saveError) => {
      if (saveError) return next(saveError);
      if (authEpoch !== req.app.locals.authEpoch) {
        return req.session.destroy((destroyError) => {
          if (destroyError) return next(destroyError);
          return res.status(401).json({ error: 'Authentication required' });
        });
      }
      return res.json({ user });
    });
  });
}

module.exports = { startUserSession };
