import { useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'

import { Button } from '../components/ui.jsx'

export default function NotFound() {
  const navigate = useNavigate()

  return (
    <div className="not-found">
      <div className="empty-state">
        <div className="big">404</div>
        <h3>We couldn't find that page</h3>
        <p>The link may be broken or the page may have moved.</p>
        <Button variant="primary" icon={ArrowLeft} onClick={() => navigate('/')}>
          Back to dashboard
        </Button>
      </div>
    </div>
  )
}
