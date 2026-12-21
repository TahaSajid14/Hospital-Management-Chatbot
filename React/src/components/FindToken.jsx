import { useState } from 'react';
import { Search, AlertTriangle } from 'lucide-react';
import { api } from '../api';
import TokenSlip from './TokenSlip';

export default function FindToken() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSearch(e) {
    e.preventDefault();
    const term = query.trim();
    if (!term) return;

    setLoading(true);
    setError('');
    try {
      const list = await api.getTokens({ search: term });
      setResults(list || []);
    } catch (err) {
      setError(err.message);
      setResults([]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="section-header no-print">
        <h2>Find My Token</h2>
        <p>Enter your Token Number (e.g., CD-001), CNIC, Name, or Phone Number to view and reprint your slip.</p>
      </div>

      <form className="card search-hero no-print" onSubmit={handleSearch}>
        <label htmlFor="find-input" style={{ fontSize: '0.84rem', fontWeight: 700 }}>
          Search Token / CNIC / Phone
        </label>
        <div className="search-row">
          <input
            id="find-input"
            type="text"
            placeholder="e.g., CD-001 or 17301-8891204-2 or 0312-9988776"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" disabled={loading || !query.trim()}>
            <Search size={16} />
            {loading ? 'Searching...' : 'Search'}
          </button>
        </div>
      </form>

      {error && (
        <div className="alert alert-danger" style={{ marginBottom: 16 }}>
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      {results !== null && results.length === 0 && !loading && (
        <div className="card empty-state">
          No token found matching <strong>&ldquo;{query}&rdquo;</strong>. Please check the token number or CNIC and try again.
        </div>
      )}

      {results && results.length > 0 && (
        <div className="slip-grid">
          {results.map((token) => (
            <TokenSlip key={token.id} token={token} />
          ))}
        </div>
      )}
    </div>
  );
}
