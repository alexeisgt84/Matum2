try {
  if (localStorage.getItem('theme') === 'dark') {
    document.documentElement.classList.remove('light');
  } else {
    document.documentElement.classList.add('light');
  }
} catch (e) {}
