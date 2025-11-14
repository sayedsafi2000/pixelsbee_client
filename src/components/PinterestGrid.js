"use client";
import { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { FaHeart, FaDownload, FaShoppingCart, FaSync } from "react-icons/fa";
import { userAPI, productAPI } from "../utils/api";
import { useCart } from "./CartContext";

export default function PinterestGrid({ images: imagesProp, category = "All", onLogin }) {
  const [images, setImages] = useState(imagesProp || []);
  const [user, setUser] = useState(null);
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const [favoriteStates, setFavoriteStates] = useState({});
  const [loadingStates, setLoadingStates] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [imageHeights, setImageHeights] = useState({});
  const [columns, setColumns] = useState([]);
  const containerRef = useRef(null);
  const imageRefs = useRef({});

  const loadProducts = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      console.log('Loading products from database...'); // Debug log
      const products = await productAPI.getAllProducts();
      console.log('Products loaded:', products); // Debug log
      
      if (products && products.length > 0) {
        console.log('Products with status:', products.map(p => ({ id: p._id, title: p.title, status: p.status }))); // Debug log
        
        // Transform products to match expected format
        const transformedProducts = products.map(product => ({
          id: product._id,
          name: product.title,
          author: product.vendor_id?.name || 'Unknown Vendor',
          authorImg: product.vendor_id?.profile_image || 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMzIiIGhlaWdodD0iMzIiIHZpZXdCb3g9IjAgMCAzMiAzMiIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPGNpcmNsZSBjeD0iMTYiIGN5PSIxNiIgcj0iMTYiIGZpbGw9IiNEN0E3QjgiLz4KPHN2ZyB4PSI4IiB5PSI4IiB3aWR0aD0iMTYiIGhlaWdodD0iMTYiIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0id2hpdGUiPgo8cGF0aCBkPSJNMTIgMTJjMi4yMSAwIDQtMS43OSA0LTQgcy0xLjc5LTQtNC00LTQgNC0xLjc5IDQtNCAxLjc5IDQgNCA0em0wIDJjLTIuNjcgMC04IDEuMzQtOCA0djJoMTZ2LTJjMC0yLjY2LTUuMzMtNC04LTR6Ii8+Cjwvc3ZnPgo8L3N2Zz4K',
          imgWatermark: product.image_url,
          originalUrl: product.original_url,
          price: product.price,
          category: product.category,
          react: 0, // Default value since server doesn't provide this
          status: product.status
        }));
        
        setImages(transformedProducts);
      } else {
        console.log('No products found in database');
        setImages([]);
      }
    } catch (error) {
      console.error('Error loading products:', error);
      setError(error.message || 'Failed to load products');
      setImages([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    
    async function loadProductsOnMount() {
      if (isMounted) {
        await loadProducts();
      }
    }
    
    loadProductsOnMount();
    
    // Fetch user for auth check - only after component is mounted
    async function fetchUser() {
      // Only access localStorage after component is mounted (client-side)
      if (typeof window !== 'undefined') {
        const token = localStorage.getItem('authToken');
        if (token) {
          try {
            const userData = await userAPI.getProfile();
            if (isMounted) {
              setUser(userData);
            }
          } catch (error) {
            console.error('Error fetching user profile:', error);
            if (isMounted) {
              setUser(null);
            }
          }
        } else {
          // No token means user is not logged in
          if (isMounted) {
            setUser(null);
          }
        }
      }
    }
    
    // Delay user fetch to avoid hydration issues
    const timer = setTimeout(() => {
      fetchUser();
    }, 100);
    
    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [imagesProp, loadProducts]);

  // Check favorite status for all images
  useEffect(() => {
    async function checkFavorites() {
      if (!user) return;
      
      const newFavoriteStates = {};
      for (let i = 0; i < images.length; i++) {
        try {
          const result = await userAPI.checkFavorite(images[i].id);
          newFavoriteStates[i] = result.isFavorite || false;
        } catch (error) {
          console.error('Error checking favorite for image', i, error);
          newFavoriteStates[i] = false;
        }
      }
      setFavoriteStates(newFavoriteStates);
    }
    
    if (user && images.length > 0) {
      checkFavorites();
    }
  }, [user, images]);

  const handleFavorite = async (idx, e) => {
    e.preventDefault();
    e.stopPropagation();
    
    if (!user) {
      if (onLogin) onLogin();
      return;
    }

    setLoadingStates(prev => ({ ...prev, [idx]: true }));
    
    try {
      const img = images[idx];
      if (favoriteStates[idx]) {
        await userAPI.removeFromFavorites(img.id);
        setFavoriteStates(prev => ({ ...prev, [idx]: false }));
      } else {
        await userAPI.addToFavorites(img.id, img);
        setFavoriteStates(prev => ({ ...prev, [idx]: true }));
      }
    } catch (error) {
      console.error('Error handling favorite:', error);
    } finally {
      setLoadingStates(prev => ({ ...prev, [idx]: false }));
    }
  };

  const { add: addToCart } = useCart();
  const [notification, setNotification] = useState("");

  // Add to cart handler with notification
  const handleAddToCart = (img, e) => {
    e.preventDefault();
    e.stopPropagation();
    addToCart(img, 1);
    setNotification("Added to cart!");
    setTimeout(() => setNotification(""), 1500);
  };

  // Replace handleDownload to only allow free products
  const handleDownload = async (idx, e) => {
    e.preventDefault();
    e.stopPropagation();
    const img = images[idx];
    if (img.price > 0) return; // Block download for paid
    if (!user) {
      if (onLogin) onLogin();
      return;
    }
    setLoadingStates(prev => ({ ...prev, [idx]: true }));
    try {
      // Add to downloads first
      await userAPI.addToDownloads(img.id, img);
      
      // Use the product API download function
      const downloadData = await productAPI.downloadProduct(img.id);
      
      // Fetch the actual image from the download URL
      const imageResponse = await fetch(downloadData.downloadUrl);
      const blob = await imageResponse.blob();
      const url = window.URL.createObjectURL(blob);
      
      // Create download link
      const a = document.createElement('a');
      a.href = url;
      a.download = downloadData.filename || (img.name ? img.name.replace(/\s+/g, '_') + '.jpg' : 'image.jpg');
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      
    } catch (error) {
      console.error('Error downloading image:', error);
      // Fallback: try direct download from original URL if available
      try {
        if (img.originalUrl) {
          const response = await fetch(img.originalUrl);
          const blob = await response.blob();
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = img.name ? img.name.replace(/\s+/g, '_') + '.jpg' : 'image.jpg';
          document.body.appendChild(a);
          a.click();
          a.remove();
          window.URL.revokeObjectURL(url);
        }
      } catch (fallbackError) {
        console.error('Fallback download also failed:', fallbackError);
      }
    } finally {
      setLoadingStates(prev => ({ ...prev, [idx]: false }));
    }
  };

  // Filter images by category if not 'All'
  const filteredImages = category === "All"
    ? images
    : images.filter((img) => img.category === category);

  // Calculate number of columns based on screen size
  const getColumnCount = useCallback(() => {
    if (typeof window === 'undefined') return 4;
    const width = window.innerWidth;
    if (width < 640) return 1; // sm
    if (width < 768) return 2; // md
    if (width < 1024) return 3; // lg
    return 4; // xl
  }, []);

  // Handle image load to get actual height
  const handleImageLoad = useCallback((idx, imgElement) => {
    if (imgElement && imgElement.naturalHeight && imgElement.naturalWidth) {
      const aspectRatio = imgElement.naturalWidth / imgElement.naturalHeight;
      const containerWidth = containerRef.current?.offsetWidth || (typeof window !== 'undefined' ? window.innerWidth : 1200);
      const columnCount = getColumnCount();
      const gap = 16; // 16px gap between columns
      const padding = 32; // 16px padding on each side (total 32px)
      const columnWidth = (containerWidth - padding - (columnCount - 1) * gap) / columnCount;
      const calculatedHeight = columnWidth / aspectRatio;
      
      setImageHeights(prev => {
        // Only update if height changed significantly to avoid unnecessary re-renders
        if (Math.abs((prev[idx] || 0) - calculatedHeight) > 10) {
          return {
            ...prev,
            [idx]: calculatedHeight
          };
        }
        return prev;
      });
    }
  }, [getColumnCount]);

  // Organize images into columns based on heights
  useEffect(() => {
    if (filteredImages.length === 0) {
      setColumns([]);
      return;
    }

    const columnCount = getColumnCount();
    const newColumns = Array.from({ length: columnCount }, () => []);
    const columnHeights = Array(columnCount).fill(0);

    filteredImages.forEach((img, idx) => {
      // Find column with minimum height
      const minHeight = Math.min(...columnHeights);
      const targetColumn = columnHeights.indexOf(minHeight);

      // Add image to that column
      newColumns[targetColumn].push({ img, idx });
      
      // Update column height (use actual height if available, otherwise estimate based on aspect ratio)
      let imgHeight = imageHeights[idx];
      if (!imgHeight) {
        // Estimate height: assume common aspect ratios
        // Most images are landscape, so estimate around 1.5:1 ratio
        const containerWidth = containerRef.current?.offsetWidth || (typeof window !== 'undefined' ? window.innerWidth : 1200);
        const gap = 16;
        const padding = 32;
        const columnWidth = (containerWidth - padding - (columnCount - 1) * gap) / columnCount;
        imgHeight = columnWidth / 1.5; // Estimate based on 1.5:1 aspect ratio
      }
      columnHeights[targetColumn] += imgHeight + 16; // 16px gap between items
    });

    setColumns(newColumns);
  }, [filteredImages, imageHeights, getColumnCount]);

  // Handle window resize
  useEffect(() => {
    const handleResize = () => {
      // Recalculate heights and columns on resize
      const columnCount = getColumnCount();
      const containerWidth = containerRef.current?.offsetWidth || window.innerWidth;
      const columnWidth = (containerWidth - (columnCount - 1) * 16) / columnCount;
      
      const newHeights = {};
      filteredImages.forEach((img, idx) => {
        const imgElement = imageRefs.current[idx];
        if (imgElement && imgElement.naturalHeight) {
          const aspectRatio = imgElement.naturalWidth / imgElement.naturalHeight;
          newHeights[idx] = columnWidth / aspectRatio;
        }
      });
      setImageHeights(newHeights);
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [filteredImages, getColumnCount]);

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-96">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-red-600 mx-auto mb-4"></div>
          <p className="text-neutral-600 dark:text-neutral-400">Loading products from database...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex justify-center items-center min-h-96">
        <div className="text-center max-w-md">
          <div className="text-red-600 mb-4">
            <svg className="w-16 h-16 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
            </svg>
            <h3 className="text-xl font-semibold mb-2">Database Connection Error</h3>
            <p className="text-sm text-neutral-600 dark:text-neutral-400 mb-4">
              {error}
            </p>
            <div className="space-y-2 text-sm text-neutral-500">
              <p>To fix this:</p>
              <ul className="list-disc list-inside space-y-1">
                <li>Ensure MySQL is running</li>
                <li>Check database connection settings</li>
                <li>Verify the server is properly configured</li>
              </ul>
            </div>
          </div>
          <button 
            onClick={() => window.location.reload()} 
            className="px-4 py-2 bg-red-600 text-white rounded-full hover:bg-red-700 transition"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="max-w-7xl mx-auto px-4">
      {notification && (
        <div className="fixed top-6 right-6 z-50 bg-green-500 text-white px-6 py-3 rounded-lg shadow-lg animate-slide-in">
          {notification}
        </div>
      )}
      
      {!loading && !error && (
        <div className="flex gap-4">
          {columns.map((column, colIdx) => (
            <div key={colIdx} className="flex-1 flex flex-col gap-4">
              {column.map(({ img, idx }) => (
                <div
                  key={idx}
                  className="rounded-lg overflow-hidden shadow hover:shadow-lg bg-white dark:bg-neutral-800 transition-shadow duration-200 relative group"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                >
                  {/* For free: click image downloads. For paid: click image goes to detail page. */}
                  {img.price > 0 ? (
                    <Link href={`/${String(img.id || img._id || '')}`} scroll={false}>
                      <img
                        ref={(el) => {
                          if (el) {
                            imageRefs.current[idx] = el;
                            if (el.complete) {
                              handleImageLoad(idx, el);
                            } else {
                              el.onload = () => handleImageLoad(idx, el);
                            }
                          }
                        }}
                        src={img.imgWatermark}
                        alt={img.name}
                        className="w-full h-auto block hover:opacity-90 transition-opacity duration-200 cursor-pointer"
                        loading="lazy"
                        style={{display:'block',width:'100%'}}
                      />
                    </Link>
                  ) : (
                    <a href="#" onClick={e => handleDownload(idx, e)}>
                      <img
                        ref={(el) => {
                          if (el) {
                            imageRefs.current[idx] = el;
                            if (el.complete) {
                              handleImageLoad(idx, el);
                            } else {
                              el.onload = () => handleImageLoad(idx, el);
                            }
                          }
                        }}
                        src={img.imgWatermark}
                        alt={img.name}
                        className="w-full h-auto block hover:opacity-90 transition-opacity duration-200 cursor-pointer"
                        loading="lazy"
                        style={{display:'block',width:'100%'}}
                      />
                    </a>
                  )}
                  {/* Action buttons on hover - Cart and Wishlist */}
                  <div className={`absolute top-4 right-4 flex gap-2 z-20 transition-opacity duration-200 ${
                    hoveredIdx === idx ? 'opacity-100' : 'opacity-0'
                  }`}>
                    <button
                      onClick={(e) => handleFavorite(idx, e)}
                      disabled={loadingStates[idx]}
                      className={`p-3 rounded-full shadow-lg transition-all ${
                        favoriteStates[idx]
                          ? 'bg-red-500 text-white'
                          : 'bg-white/95 dark:bg-neutral-800/95 text-red-500 hover:bg-red-100 dark:hover:bg-red-900'
                      }`}
                      style={{ cursor: 'pointer' }}
                      title="Add to Wishlist"
                    >
                      <FaHeart className="text-base" />
                    </button>
                    {img.price > 0 ? (
                      <button
                        onClick={e => handleAddToCart(img, e)}
                        className="p-3 rounded-full shadow-lg bg-green-600 text-white hover:bg-green-700 transition-all"
                        style={{ cursor: 'pointer' }}
                        title="Add to Cart"
                      >
                        <FaShoppingCart className="text-base" />
                      </button>
                    ) : (
                      <button
                        onClick={e => handleDownload(idx, e)}
                        disabled={loadingStates[idx]}
                        className="p-3 rounded-full shadow-lg bg-blue-600 text-white hover:bg-blue-700 transition-all"
                        style={{ cursor: 'pointer' }}
                        title="Download"
                      >
                        <FaDownload className="text-base" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
      <style jsx>{`
        @keyframes slide-in {
          from {
            transform: translateX(100%);
            opacity: 0;
          }
          to {
            transform: translateX(0);
            opacity: 1;
          }
        }
        .animate-slide-in {
          animation: slide-in 0.3s ease-out;
        }
      `}</style>
    </div>
  );
} 