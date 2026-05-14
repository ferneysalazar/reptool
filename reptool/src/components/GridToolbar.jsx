import { useState, useRef, useEffect } from 'react'

const FILTER_KEYWORDS = {
  indiv: 'individuals', entit: 'entities', organ: 'entities', edite: 'edited', error: 'errors',
}

export default function GridToolbar({
  hoveredRow,
  allowSelection, selectedCount,
  filterText, filterMode, rowCount,
  totalPages,
  showErrorsOnly, allowFormView, spacing,
  editedIds,
  onSearchCommit,        // (filterText, filterMode) => void
  onGoToPage,            // (pageNum) => void
  onShowErrorsOnlyToggle,
  onFormViewToggle,
  onSelectionToggle,
  onDeleteSelected,
  onValidateSelected,
  onValidateAll,
  onSpacingChange,
  onClearData,
  onHelp,
}) {
  const [filterInput, setFilterInput] = useState('')
  const [searchMessage, setSearchMessage] = useState(null)
  const [gotoValue, setGotoValue] = useState('')
  const [showMenu, setShowMenu] = useState(false)
  const [showToolbar, setShowToolbar] = useState(true)
  const menuAnchorRef = useRef(null)

  // Closes the hamburger menu when the user clicks anywhere outside it
  useEffect(() => {
    if (!showMenu) return
    function handleOutsideClick(e) {
      if (menuAnchorRef.current && !menuAnchorRef.current.contains(e.target)) {
        setShowMenu(false)
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [showMenu])

  // Validates the search input and commits a filter or text search to the parent
  function handleSearch() {
    const trimmed = filterInput.trim()
    if (trimmed.toLowerCase().startsWith('filter:')) {
      const keyword = trimmed.slice(7).trim().toLowerCase().slice(0, 5)
      const mode = FILTER_KEYWORDS[keyword]
      if (!mode) {
        setSearchMessage('Unknown filter. Valid: individuals, entities, organization, edited, errors')
        return
      }
      setSearchMessage(null)
      onSearchCommit('', mode)
      return
    }
    if (trimmed.length < 3) {
      setSearchMessage('Minimum 3 characters to search')
      onSearchCommit('', null)
      return
    }
    setSearchMessage(null)
    onSearchCommit(trimmed, null)
  }

  function handleReset() {
    setFilterInput('')
    setSearchMessage(null)
    onSearchCommit('', null)
  }

  function goToPage(e) {
    e.preventDefault()
    const val = parseInt(gotoValue, 10)
    if (!isNaN(val) && val >= 1 && val <= totalPages) onGoToPage(val)
    setGotoValue('')
  }

  const showSearchMessage = searchMessage ||
    (filterText && rowCount === 0) ||
    (filterMode && rowCount === 0)

  return (
    <>
      <div className="grid-toolbar">
        <div className="row-info-bar">
          {hoveredRow && (
            <span>
              <span className="row-info-num">#{hoveredRow.num}</span>
              {hoveredRow.text && <span className="row-info-text"> {hoveredRow.text}</span>}
            </span>
          )}
        </div>
        {allowSelection && selectedCount > 0 && (
          <span className="selection-info">
            <span className="selection-count">{selectedCount} selected</span>
            <button className="selection-delete-link" onClick={onDeleteSelected}>delete</button>
          </span>
        )}
        {showToolbar && (
          <div className="toolbar-controls">
            <div className="search-form">
              <input
                type="text"
                className="search-input"
                placeholder="Search…"
                value={filterInput}
                onChange={e => { setFilterInput(e.target.value); setSearchMessage(null) }}
                onKeyDown={e => e.key === 'Enter' && handleSearch()}
              />
              <button
                type="button"
                className="btn"
                style={filterInput ? { background: '#429ae5', color: '#fff' } : { background: '#e5e7eb', color: '#9ca3af' }}
                onClick={handleSearch}
              >
                Search
              </button>
              <button type="button" className="btn btn--ghost" onClick={handleReset}>Reset</button>
            </div>
            <div className="toolbar-separator" />
            <form className="goto-form" onSubmit={goToPage}>
              <label htmlFor="goto-page">Page</label>
              <input
                id="goto-page"
                name="page"
                type="number"
                min={1}
                max={totalPages}
                placeholder="1"
                className="goto-input"
                value={gotoValue}
                onChange={e => setGotoValue(e.target.value)}
              />
              <span className="goto-total">of {totalPages}</span>
              <button
                type="submit"
                className="btn"
                style={gotoValue ? { background: '#429ae5', color: '#fff' } : { background: '#e5e7eb', color: '#9ca3af' }}
              >
                Go
              </button>
            </form>
          </div>
        )}
        <div className="toolbar-menu-anchor" ref={menuAnchorRef}>
          <button
            type="button"
            className={`hamburger-btn${showMenu ? ' hamburger-btn--active' : ''}`}
            aria-label="Menu"
            onClick={() => setShowMenu(v => !v)}
          >
            <svg width="15" height="15" viewBox="0 0 15 15" fill="none" aria-hidden="true">
              <path d="M2 4.5h11M2 7.5h11M2 10.5h11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
            </svg>
          </button>
          {showMenu && (
            <div className="toolbar-menu">
              <button type="button" className="toolbar-menu__item" onClick={() => setShowToolbar(v => !v)}>
                <span className="toolbar-menu__check">{showToolbar ? '✓' : ''}</span>
                Show toolbar
              </button>
              <button type="button" className="toolbar-menu__item" onClick={onShowErrorsOnlyToggle}>
                <span className="toolbar-menu__check">{showErrorsOnly ? '✓' : ''}</span>
                Show errors only
              </button>
              <button type="button" className="toolbar-menu__item" onClick={onFormViewToggle}>
                <span className="toolbar-menu__check">{allowFormView ? '✓' : ''}</span>
                Allow Form view
              </button>
              <button type="button" className="toolbar-menu__item" onClick={onSelectionToggle}>
                <span className="toolbar-menu__check">{allowSelection ? '✓' : ''}</span>
                Record selection mode
              </button>
              <div className="toolbar-menu__divider" />
              <button
                type="button"
                className="toolbar-menu__item"
                disabled={!allowSelection || selectedCount === 0}
                onClick={() => { setShowMenu(false); onValidateSelected() }}
              >
                <span className="toolbar-menu__check" />
                Validate Selected
              </button>
              <button
                type="button"
                className="toolbar-menu__item"
                onClick={() => { setShowMenu(false); onValidateAll() }}
              >
                <span className="toolbar-menu__check" />
                Validate and Process
              </button>
              <div className="toolbar-menu__divider" />
              <button type="button" className="toolbar-menu__item" onClick={() => onSpacingChange('comfortable')}>
                <span className="toolbar-menu__check">{spacing === 'comfortable' ? '✓' : ''}</span>
                Comfortable mode
              </button>
              <button type="button" className="toolbar-menu__item" onClick={() => onSpacingChange('compact')}>
                <span className="toolbar-menu__check">{spacing === 'compact' ? '✓' : ''}</span>
                Compact mode
              </button>
              <div className="toolbar-menu__divider" />
              <button
                type="button"
                className="toolbar-menu__item toolbar-menu__item--danger"
                onClick={() => { setShowMenu(false); onClearData() }}
              >
                <span className="toolbar-menu__check" />
                Clear data
              </button>
              <div className="toolbar-menu__divider" />
              <button
                type="button"
                className="toolbar-menu__item"
                onClick={() => { setShowMenu(false); onHelp() }}
              >
                <span className="toolbar-menu__check" />
                Help
              </button>
            </div>
          )}
        </div>
      </div>
      {showSearchMessage && (
        <div className={`search-message${searchMessage ? ' search-message--warn' : ' search-message--no-results'}`}>
          {searchMessage || (filterMode
            ? `No records found for filter: ${filterMode}`
            : `No records found for the search text "${filterText}"`)}
        </div>
      )}
    </>
  )
}
