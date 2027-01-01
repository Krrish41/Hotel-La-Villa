import { createContext, use, useId, useState } from 'react';

const Problems = createContext({});

// What to write under a field, or nothing. The rules are the attributes of the field, the words come with it.
function problemOf(field) {
  if (!field.willValidate) return '';
  if (field.required && (field.validity.valueMissing || !field.value.trim())) return field.dataset.missing;
  return field.validity.valid ? '' : field.dataset.wrong;
}

// A form that says under each field what is missing, in place of the bubbles of the browser. `onSubmit` is called only
// when every field is right. Otherwise the first wrong field gets the focus.
export function Form({ onSubmit, children, ...props }) {
  const [problems, setProblems] = useState({});

  const submit = (event) => {
    event.preventDefault();
    const found = {};
    let first = null;
    for (const field of event.currentTarget.elements) {
      const problem = field.name && !found[field.name] && problemOf(field);
      if (!problem) continue;
      found[field.name] = problem;
      first ??= field;
    }
    setProblems(found);
    if (first) first.focus();
    else onSubmit(event);
  };

  // A message stays until the value is right.
  const check = ({ target }) => {
    if (problems[target.name]) setProblems({ ...problems, [target.name]: problemOf(target) });
  };

  return (
    <Problems value={problems}>
      <form {...props} noValidate onSubmit={submit} onChange={check}>
        {children}
      </form>
    </Problems>
  );
}

// The message of a field and the attributes that lead a screen reader to it
export function useProblem(name) {
  const id = useId();
  const problem = use(Problems)[name];
  return {
    attributes: problem ? { 'aria-invalid': true, 'aria-describedby': id } : {},
    message: problem ? (
      <p className="problem" id={id}>
        {problem}
      </p>
    ) : null,
  };
}

// `missing` is said about an empty field, `wrong` about a value that can't be right.
export function Field({ label, name, missing, wrong, ...props }) {
  const id = useId();
  const { attributes, message } = useProblem(name);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} name={name} required data-missing={missing} data-wrong={wrong} {...attributes} {...props} />
      {message}
    </div>
  );
}

const EMAIL_WRONG = 'An email looks like name@example.com.';

export const EmailField = (props) => <Field label="Email" name="email" type="email" maxLength={255} wrong={EMAIL_WRONG} {...props} />;

export const PhoneField = (props) => (
  <Field
    label="Phone number"
    name="phone"
    type="tel"
    maxLength={32}
    pattern="\+?[0-9\s\-]{7,}"
    wrong="Enter at least 7 digits. Spaces and a + are fine."
    {...props}
  />
);
