import React, { useState } from 'react'
import { exportExcel, exportPdf } from '../utils/api'
import { downloadBlob } from '../utils/download'
import { PageHeader, Panel } from './ui'
import { FileSpreadsheet, FileText } from 'lucide-react'

export default function ExportSection() {
  const [dataType, setDataType] = useState('all')
  const [period, setPeriod] = useState('all')
  const [exporting, setExporting] = useState(false)
  const [message, setMessage] = useState(null)

  const periods = [
    { value: 'daily', label: 'Today' },
    { value: 'weekly', label: 'This week' },
    { value: 'monthly', label: 'This month' },
    { value: 'yearly', label: 'This year' },
    { value: 'all', label: 'All time' },
  ]

  const dataTypes = [
    { value: 'all', label: 'All data' },
    { value: 'spending', label: 'Spending' },
    { value: 'worklog', label: 'Work log' },
    { value: 'todos', label: 'To-do list' },
    { value: 'schedule', label: 'Schedule' },
  ]

  async function handleExport(format) {
    setExporting(true)
    setMessage(null)
    try {
      const suffix = `${dataType}_${period}`
      if (format === 'excel') {
        const res = await exportExcel(dataType, period)
        downloadBlob(res.data, `productivity_${suffix}.xlsx`)
      } else {
        const res = await exportPdf(dataType, period)
        downloadBlob(res.data, `productivity_${suffix}.pdf`)
      }
      setMessage({ ok: true, text: `Your ${format === 'excel' ? 'Excel' : 'PDF'} file has been downloaded.` })
    } catch (err) {
      console.error('Export failed:', err)
      setMessage({ ok: false, text: 'The export failed. Check your connection, then try again.' })
    }
    setExporting(false)
  }

  return (
    <>
      <PageHeader title="Export" description="Download your records as a spreadsheet or a printable report." />

      {message && <div className={`alert ${message.ok ? 'success' : 'error'}`} role="status">{message.text}</div>}

      <Panel title="Create a report">
        <div className="form-row">
          <div className="form-group">
            <label htmlFor="ex-type">Data</label>
            <select id="ex-type" value={dataType} onChange={(e) => setDataType(e.target.value)}>
              {dataTypes.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label htmlFor="ex-period">Period</label>
            <select id="ex-period" value={period} onChange={(e) => setPeriod(e.target.value)}>
              {periods.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => handleExport('excel')} disabled={exporting}>
            <FileSpreadsheet size={17} aria-hidden="true" /> {exporting ? 'Preparing' : 'Download Excel'}
          </button>
          <button type="button" className="btn btn-outline" onClick={() => handleExport('pdf')} disabled={exporting}>
            <FileText size={17} aria-hidden="true" /> {exporting ? 'Preparing' : 'Download PDF'}
          </button>
        </div>
      </Panel>

      <Panel title="What each report includes" flush>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Data</th><th>Columns</th></tr></thead>
            <tbody>
              <tr><td className="strong nowrap">Spending</td><td>Date, category, amount and description</td></tr>
              <tr><td className="strong nowrap">Work log</td><td>Date, task, project, hours and notes</td></tr>
              <tr><td className="strong nowrap">To-do list</td><td>Task, priority, status and due date</td></tr>
              <tr><td className="strong nowrap">Schedule</td><td>Date, start and end time, and whether the event repeats</td></tr>
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  )
}
