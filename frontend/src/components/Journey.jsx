// The project as one path: each step uses the work of the steps before it.
import { Link } from 'react-router-dom'

import { JOURNEY } from '../lib/navigation.js'

export default function Journey() {
  return (
    <nav className="journey" aria-label="From raw data to savings">
      <ol>
        {JOURNEY.map(({ path, icon: Icon, step, question, tone, name }, index) => (
          <li key={path}>
            <Link to={path} title={name}>
              <span className={`journey-icon tone-${tone}`}>
                <Icon size={18} />
              </span>
              <strong>
                {index + 1}. {step}
              </strong>
              <small>{question}</small>
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  )
}
