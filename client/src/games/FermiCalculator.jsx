import { useState } from 'react'
import { parseFermiExpression } from '../../../shared/fermi-rules.mjs'

const keys = [
  { label: '7', value: '7' },
  { label: '8', value: '8' },
  { label: '9', value: '9' },
  { label: '÷', value: '÷', name: 'divide' },
  { label: '4', value: '4' },
  { label: '5', value: '5' },
  { label: '6', value: '6' },
  { label: '×', value: '×', name: 'multiply' },
  { label: '1', value: '1' },
  { label: '2', value: '2' },
  { label: '3', value: '3' },
  { label: '−', value: '-', name: 'minus' },
  { label: '0', value: '0' },
  { label: '.', value: '.' },
  { label: ',', value: ',' },
  { label: '+', value: '+' },
  { label: '(', value: '(' },
  { label: ')', value: ')' },
  { label: 'k', value: 'k', name: 'thousand suffix' },
  { label: 'm', value: 'm', name: 'million suffix' },
  { label: 'b', value: 'b', name: 'billion suffix' },
  { label: 't', value: 't', name: 'trillion suffix' },
]

export default function FermiCalculator({ value, onChange, onClose, disabled = false }) {
  const [notes, setNotes] = useState('')
  const [result, setResult] = useState('')
  const [error, setError] = useState('')

  function append(token) {
    onChange(`${value}${token}`)
    setResult('')
    setError('')
  }

  function calculate() {
    try {
      const parsed = parseFermiExpression(value)
      const formatted = String(parsed)
      onChange(formatted)
      setResult(formatted)
      setError('')
    } catch (cause) {
      setResult('')
      setError(cause.message)
    }
  }

  return (
    <section className="fermi-calculator" aria-labelledby="fermi-calculator-title">
      <div className="fermi-calculator-heading">
        <div>
          <div className="eyebrow">Work it out</div>
          <h2 id="fermi-calculator-title">Calculator</h2>
        </div>
        <button className="fermi-close" type="button" onClick={onClose}>
          Close
        </button>
      </div>

      <label className="fermi-calc-label" htmlFor="fermi-calc-expression">
        Expression
      </label>
      <input
        id="fermi-calc-expression"
        className="fermi-calc-expression"
        inputMode="decimal"
        autoComplete="off"
        spellCheck="false"
        value={value}
        disabled={disabled}
        onChange={(event) => {
          onChange(event.target.value)
          setResult('')
          setError('')
        }}
      />
      <div className="fermi-keypad" aria-label="Calculator keypad">
        {keys.map((key) => (
          <button
            key={`${key.label}-${key.value}`}
            type="button"
            aria-label={key.name ? `Insert ${key.name}` : `Insert ${key.label}`}
            disabled={disabled}
            onClick={() => append(key.value)}
          >
            {key.label}
          </button>
        ))}
        <button
          className="fermi-key-action"
          type="button"
          aria-label="Backspace"
          disabled={disabled}
          onClick={() => {
            onChange(value.slice(0, -1))
            setResult('')
            setError('')
          }}
        >
          ⌫
        </button>
        <button
          className="fermi-key-action"
          type="button"
          disabled={disabled}
          onClick={() => {
            onChange('')
            setResult('')
            setError('')
          }}
        >
          Clear
        </button>
        <button className="fermi-key-equals" type="button" disabled={disabled} onClick={calculate}>
          Use estimate
        </button>
      </div>
      {error && <p className="fermi-calculator-error" role="alert">{error}</p>}
      {result && <p className="fermi-calculator-result" role="status">Estimate set to {result}</p>}

      <label className="fermi-notes-label" htmlFor="fermi-scratchpad">
        Scratchpad <span>Only on this device</span>
      </label>
      <textarea
        id="fermi-scratchpad"
        className="fermi-scratchpad"
        rows="5"
        value={notes}
        onChange={(event) => setNotes(event.target.value)}
        placeholder="Jot down assumptions and rough steps…"
      />
    </section>
  )
}
