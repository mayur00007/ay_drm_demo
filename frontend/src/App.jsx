import { useState } from 'react';
import Uploader from './components/Uploader';
import VideoGallery from './components/VideoGallery';

export default function App() {
  const [view, setView] = useState('gallery'); // 'admin' or 'gallery'

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Header */}
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 py-6">
          <h1 className="text-3xl font-bold text-gray-900">Video Platform</h1>
        </div>
      </header>

      {/* Navigation Tabs */}
      <nav className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 flex gap-8">
          <button
            onClick={() => setView('gallery')}
            className={`px-4 py-4 text-sm font-medium border-b-2 transition-colors ${
              view === 'gallery'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            Video Gallery
          </button>
          <button
            onClick={() => setView('admin')}
            className={`px-4 py-4 text-sm font-medium border-b-2 transition-colors ${
              view === 'admin'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            Admin Upload
          </button>
        </div>
      </nav>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-12">
        {view === 'gallery' && <VideoGallery />}
        {view === 'admin' && <Uploader />}
      </main>
    </div>
  );
}
