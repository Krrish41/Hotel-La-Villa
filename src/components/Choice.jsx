import { useId, useLayoutEffect, useRef, useState } from 'react';

// A selection list in the look of the site. It sends its value under `name`, like a select.
// The list lies in the top layer of the browser, which closes it with Escape and by a click outside.
export default function Choice({ label, name, options, defaultValue = options[0].value }) {
  const [value, setValue] = useState(defaultValue);
  const [active, setActive] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const button = useRef(null);
  const list = useRef(null);
  const typed = useRef({ text: '', at: 0 });
  const id = useId();
  const chosen = Math.max(0, options.findIndex((o) => o.value === value));

  useLayoutEffect(() => {
    if (!isOpen) return undefined;
    const place = () => {
      const box = button.current.getBoundingClientRect();
      const height = list.current.offsetHeight;
      const fitsBelow = box.bottom + 4 + height <= innerHeight || box.top < height;
      Object.assign(list.current.style, {
        left: `${box.left}px`,
        width: `${box.width}px`,
        top: `${fitsBelow ? box.bottom + 4 : box.top - height - 4}px`,
      });
    };
    place();
    addEventListener('scroll', place, { passive: true, capture: true });
    addEventListener('resize', place);
    return () => {
      removeEventListener('scroll', place, { capture: true });
      removeEventListener('resize', place);
    };
  }, [isOpen]);

  const open = () => {
    setActive(chosen);
    list.current.showPopover();
    setIsOpen(true); // at once, because the browser tells it only after the next keys
  };
  const close = () => {
    list.current.hidePopover();
    setIsOpen(false);
  };
  const choose = (i) => {
    setValue(options[i].value);
    close();
    button.current.focus();
  };
  const press = (event) => {
    const last = options.length - 1;
    const steps = { ArrowDown: Math.min(last, active + 1), ArrowUp: Math.max(0, active - 1), Home: 0, End: last };
    if (!isOpen) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
        event.preventDefault();
        open();
      }
      return;
    }
    if (event.key in steps) {
      event.preventDefault();
      setActive(steps[event.key]);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      choose(active);
    } else if (event.key === 'Escape') {
      event.preventDefault(); // closes only the list, not the dialog around it
      close();
    } else if (event.key === 'Tab') {
      close();
    } else if (event.key.length === 1) {
      const now = Date.now();
      typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : '') + event.key.toLowerCase(), at: now };
      const found = options.findIndex((o) => o.label.toLowerCase().startsWith(typed.current.text));
      if (found >= 0) setActive(found);
    }
  };

  return (
    <div className="field">
      <span id={`${id}-label`}>{label}</span>
      <button
        ref={button}
        type="button"
        id={id}
        className="picker choice"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={`${id}-list`}
        aria-labelledby={`${id}-label ${id}`}
        aria-activedescendant={isOpen ? `${id}-${active}` : undefined}
        // The press that closes the open list must not open it again with its click.
        onPointerDown={(event) => isOpen && event.preventDefault()}
        onClick={() => (isOpen ? close() : open())}
        onKeyDown={press}
      >
        {options[chosen].label}
      </button>
      <input type="hidden" name={name} value={value} />
      <ul ref={list} id={`${id}-list`} popover="auto" className="choices" role="listbox" aria-labelledby={`${id}-label`} onToggle={(e) => setIsOpen(e.newState === 'open')}>
        {options.map((option, i) => (
          <li
            key={option.value}
            id={`${id}-${i}`}
            role="option"
            aria-selected={i === chosen}
            className={i === active ? 'active' : undefined}
            onPointerEnter={() => setActive(i)}
            onClick={() => choose(i)}
          >
            {option.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
