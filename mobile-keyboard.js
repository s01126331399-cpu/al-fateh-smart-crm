// Android/iOS visual viewport support: prevent the keyboard from covering forms.
    (() => {
      const vv = window.visualViewport;
      const updateKeyboardState = () => {
        const keyboardLikelyOpen = !!vv && (window.innerHeight - vv.height) > 150;
        document.body.classList.toggle('keyboard-open', keyboardLikelyOpen);
      };
      if (vv) {
        vv.addEventListener('resize', updateKeyboardState, { passive: true });
        vv.addEventListener('scroll', updateKeyboardState, { passive: true });
      }
      window.addEventListener('resize', updateKeyboardState, { passive: true });
      document.addEventListener('focusin', (event) => {
        const field = event.target;
        if (!field || !field.matches('input, textarea, select')) return;
        window.setTimeout(() => {
          field.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
          updateKeyboardState();
        }, 280);
      });
      document.addEventListener('focusout', () => {
        window.setTimeout(updateKeyboardState, 220);
      });
      updateKeyboardState();
    })();
