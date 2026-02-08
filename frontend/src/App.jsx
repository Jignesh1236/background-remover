import { useState } from 'react'
import CanvasEditor from './CanvasEditor'

function App() {
  const [selectedFile, setSelectedFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [processedImage, setProcessedImage] = useState(null)
  const [loading, setLoading] = useState(false)
  const [isEditing, setIsEditing] = useState(false)

  const handleFileChange = (e) => {
    const file = e.target.files[0]
    if (file) {
      setSelectedFile(file)
      setPreview(URL.createObjectURL(file))
      setProcessedImage(null)
      setIsEditing(false)
    }
  }

  const handleSaveEdit = (newImageUrl) => {
    setProcessedImage(newImageUrl)
    setIsEditing(false)
  }

  const handleUpload = async () => {
    if (!selectedFile) return

    setLoading(true)
    const formData = new FormData()
    formData.append('file', selectedFile)

    try {
      const apiUrl = import.meta.env.VITE_API_URL || ''
      const response = await fetch(`${apiUrl}/remove-bg`, {
        method: 'POST',
        body: formData,
      })

      if (response.ok) {
        const blob = await response.blob()
        const url = URL.createObjectURL(blob)
        setProcessedImage(url)
      } else {
        const errorData = await response.json().catch(() => ({}))
        console.error('Failed to process image', errorData)
        alert(`Failed to process image: ${errorData.error || response.statusText}`)
      }
    } catch (error) {
      console.error('Error:', error)
      alert(`Error: ${error.message}`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-100 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto">
        <div className="text-center mb-10">
          <h1 className="text-4xl font-bold text-gray-900 mb-2">Background Remover</h1>
          <p className="text-lg text-gray-600">Upload an image to remove its background instantly</p>
        </div>

        <div className="bg-white rounded-lg shadow-xl overflow-hidden p-8">
          <div className="flex flex-col items-center justify-center space-y-6">
            <div className="w-full max-w-md">
              <label className="flex flex-col items-center justify-center w-full h-64 border-2 border-gray-300 border-dashed rounded-lg cursor-pointer bg-gray-50 hover:bg-gray-100 transition-colors">
                <div className="flex flex-col items-center justify-center pt-5 pb-6">
                  <svg className="w-10 h-10 mb-3 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"></path>
                  </svg>
                  <p className="mb-2 text-sm text-gray-500"><span className="font-semibold">Click to upload</span> or drag and drop</p>
                  <p className="text-xs text-gray-500">PNG, JPG or JPEG</p>
                </div>
                <input type="file" className="hidden" onChange={handleFileChange} accept="image/*" />
              </label>
            </div>

            {selectedFile && (
              <div className="flex flex-col items-center w-full">
                <button
                  onClick={handleUpload}
                  disabled={loading}
                  className={`px-8 py-3 rounded-md text-white font-medium transition-colors ${
                    loading ? 'bg-indigo-400 cursor-not-allowed' : 'bg-indigo-600 hover:bg-indigo-700'
                  }`}
                >
                  {loading ? 'Processing...' : 'Remove Background'}
                </button>
                {loading && (
                  <p className="mt-2 text-sm text-gray-500">
                    Processing image... (First time may take longer to download models)
                  </p>
                )}
              </div>
            )}

            {isEditing && preview && processedImage ? (
              <CanvasEditor
                originalUrl={preview}
                processedUrl={processedImage}
                onSave={handleSaveEdit}
                onCancel={() => setIsEditing(false)}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 w-full mt-8">
                {preview && (
                  <div className="flex flex-col items-center">
                    <h3 className="text-lg font-medium text-gray-900 mb-2">Original</h3>
                    <div className="border rounded-lg overflow-hidden bg-gray-50 p-2">
                      <img src={preview} alt="Original" className="max-w-full h-auto max-h-96 object-contain" />
                    </div>
                  </div>
                )}

                {processedImage && (
                  <div className="flex flex-col items-center">
                    <h3 className="text-lg font-medium text-gray-900 mb-2">Result</h3>
                    <div className="border rounded-lg overflow-hidden bg-[url('https://media.istockphoto.com/id/1226303273/vector/transparent-background-checkerboard-seamless-pattern.jpg?s=612x612&w=0&k=20&c=62XJ6pB1Qn0bM1o7jK8n3q4q5r6s7t8u9v0w1x2y3z')] bg-repeat p-2">
                      <img src={processedImage} alt="Processed" className="max-w-full h-auto max-h-96 object-contain" />
                    </div>
                    
                    <div className="flex space-x-4 mt-4">
                      <button
                        onClick={() => setIsEditing(true)}
                        className="px-4 py-2 rounded-md bg-blue-600 text-white font-medium hover:bg-blue-700 transition-colors"
                      >
                        Edit / Refine
                      </button>
                      <a
                        href={processedImage}
                        download="removed-bg.png"
                        className="px-4 py-2 rounded-md border border-gray-300 bg-white text-gray-700 font-medium hover:bg-gray-50 transition-colors"
                      >
                        Download
                      </a>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default App
