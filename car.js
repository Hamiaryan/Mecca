import React, { useState, useEffect } from 'react';
import { initializeApp } from "firebase/app";
import { getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, updatePassword } from "firebase/auth";
import { getFirestore, doc, setDoc, getDoc, collection, query, onSnapshot, updateDoc, addDoc, serverTimestamp, getDocs, where, deleteDoc } from "firebase/firestore";
import { getDatabase, ref, onValue, push } from "firebase/database";

// IMPORTANT: Replace with your Firebase project's configuration.
const firebaseConfig = {
  apiKey: "AIzaSyBCAx1joGPvnE5Oe-xHMYx8zs0BLEUkPhU",
  authDomain: "carservice-4fab0.firebaseapp.com",
  databaseURL: "https://carservice-4fab0-default-rtdb.firebaseio.com",
  projectId: "carservice-4fab0",
  storageBucket: "carservice-4fab0.firebasestorage.app",
  messagingSenderId: "817168423352",
  appId: "1:817168423352:web:3e5f0fc16b554b40f2974d",
  measurementId: "G-N2WXGER4FH"
};

// Initialize Firebase services
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const rtdb = getDatabase(app);

// Tailwind CSS is configured via the CDN link in the HTML.
// This is a self-contained React app within a single file.

/**
 * Calculates the distance between two locations using the Haversine formula.
 * @param {string} loc1 - The first location as a string "lat,lng".
 * @param {string} loc2 - The second location as a string "lat,lng".
 * @returns {number} The distance in kilometers, or Infinity if locations are invalid.
 */
const calculateDistance = (loc1, loc2) => {
  if (!loc1 || !loc2 || typeof loc1 !== 'string' || typeof loc2 !== 'string') return Infinity;

  // Simple mock location parsing for demonstration
  const [lat1, lng1] = loc1.split(',').map(Number);
  const [lat2, lng2] = loc2.split(',').map(Number);

  if (isNaN(lat1) || isNaN(lng1) || isNaN(lat2) || isNaN(lng2)) return Infinity;

  const R = 6371; // Radius of Earth in kilometers
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c; // Distance in km
};

// Main App Component
const App = () => {
  const [user, setUser] = useState(null);
  const [userRole, setUserRole] = useState(null); // 'user', 'mechanic' or 'admin'
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState('landing'); // 'landing', 'userDashboard', 'mechanicDashboard', 'adminDashboard', 'userAuth', 'mechanicAuth', 'adminLogin'

  useEffect(() => {
    // One-time setup to create a default admin account
    const setupAdmin = async () => {
      const adminEmail = "admin@example.com";
      const adminPassword = "Admin123!"; // Hardcoded for this demonstration
      try {
        const userCredential = await createUserWithEmailAndPassword(auth, adminEmail, adminPassword);
        const adminUid = userCredential.user.uid;
        // Also create the Firestore document if it doesn't exist
        const adminRef = doc(db, "admins", adminUid);
        await setDoc(adminRef, {
          email: adminEmail,
          role: "admin"
        }, { merge: true }); // Use merge:true to avoid overwriting existing data
        console.log("Admin user created successfully.");
        // We log out the new admin user to allow for proper login via the form
        await signOut(auth);
      } catch (error) {
        if (error.code === 'auth/email-already-in-use') {
          console.log("Admin user already exists. Skipping creation.");
        } else {
          console.error("Error setting up admin:", error);
        }
      }
    };

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        console.log("Authenticated user:", currentUser.uid);
        setUser(currentUser);
        // Check for user's role in different collections
        const userDoc = await getDoc(doc(db, "users", currentUser.uid));
        if (userDoc.exists()) {
          setUserRole(userDoc.data().role);
          setView('userDashboard');
        } else {
          const mechanicDoc = await getDoc(doc(db, "mechanics", currentUser.uid));
          if (mechanicDoc.exists()) {
            setUserRole('mechanic');
            setView('mechanicDashboard');
          } else {
            const adminDoc = await getDoc(doc(db, "admins", currentUser.uid));
            if (adminDoc.exists()) {
              setUserRole('admin');
              setView('adminDashboard');
            } else {
              setUserRole(null);
              setView('landing');
            }
          }
        }
      } else {
        console.log("No user authenticated.");
        setUser(null);
        setUserRole(null);
        setView('landing');
      }
      setLoading(false);
    });

    setupAdmin();

    return () => unsubscribe();
  }, []);

  const handleLogout = async () => {
    try {
      await signOut(auth);
      setView('landing');
    } catch (error) {
      console.error("Error logging out:", error);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-100">
        <div className="text-xl font-semibold text-gray-700">Loading...</div>
      </div>
    );
  }

  const renderContent = () => {
    if (user && userRole === 'user') {
      return <UserDashboard user={user} db={db} rtdb={rtdb} handleLogout={handleLogout} />;
    }
    if (user && userRole === 'mechanic') {
      return <MechanicDashboard user={user} db={db} rtdb={rtdb} handleLogout={handleLogout} />;
    }
    if (user && userRole === 'admin') {
      return <AdminDashboard user={user} db={db} handleLogout={handleLogout} />;
    }

    switch (view) {
      case 'landing':
        return (
          <div className="flex flex-col items-center justify-center p-8 bg-gray-100 rounded-lg shadow-xl">
            <h1 className="text-4xl font-bold text-gray-800 mb-6">Welcome to Car Service</h1>
            <p className="text-xl text-gray-600 mb-8 text-center">Get your car repaired by the best mechanics in your area.</p>
            <div className="w-full max-w-sm">
                <GuestRequestForm db={db} />
            </div>
            <div className="mt-8 text-center">
              <button onClick={() => setView('userAuth')} className="px-4 py-2 text-blue-600 hover:underline">
                User Login / Signup
              </button>
              <span className="mx-2 text-gray-400">|</span>
              <button onClick={() => setView('mechanicLogin')} className="px-4 py-2 text-blue-600 hover:underline">
                Mechanic Login
              </button>
              <span className="mx-2 text-gray-400">|</span>
              <button onClick={() => setView('adminLogin')} className="px-4 py-2 text-blue-600 hover:underline">
                Admin Login
              </button>
            </div>
          </div>
        );
      case 'userAuth':
        return <UserAuthForm setView={setView} />;
      case 'mechanicLogin':
        return <MechanicAuthForm setView={setView} />;
      case 'adminLogin':
        return <AdminAuthForm setView={setView} />;
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="max-w-2xl w-full">
        <header className="flex justify-between items-center bg-white p-4 rounded-t-lg shadow-sm border-b">
          <h1 className="text-2xl font-bold text-blue-600">CarService</h1>
          {user && (
            <div className="flex items-center">
              <span className="mr-4 text-sm text-gray-600">Logged in as {userRole} ({user.uid.substring(0, 8)}...)</span>
              <button onClick={handleLogout} className="px-4 py-2 text-sm text-white bg-red-500 rounded-lg hover:bg-red-600 transition-colors">
                Logout
              </button>
            </div>
          )}
        </header>
        <main className="bg-white p-6 rounded-b-lg shadow-lg">
          {renderContent()}
        </main>
      </div>
    </div>
  );
};

// Component for unauthenticated users to create a request
const GuestRequestForm = ({ db }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');
  const [mainService, setMainService] = useState('');
  const [subService, setSubService] = useState('');
  const [services, setServices] = useState([]);
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  
  useEffect(() => {
    const q = query(collection(db, "services"));
    const unsubscribe = onSnapshot(q, (querySnapshot) => {
      const fetchedServices = [];
      querySnapshot.forEach((doc) => {
        fetchedServices.push({ ...doc.data(), id: doc.id });
      });
      setServices(fetchedServices);
      if (fetchedServices.length > 0) {
        setMainService(fetchedServices[0].name);
      }
    });
    return () => unsubscribe();
  }, [db]);

  useEffect(() => {
    // Reset subservice when main service changes
    const selectedMainService = services.find(s => s.name === mainService);
    if (selectedMainService?.subservices?.length > 0) {
      setSubService(selectedMainService.subservices[0].name);
    } else {
      setSubService('');
    }
    setDescription('');
  }, [mainService, services]);

  const handleSubmitRequest = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    if (!name || !email || !phone || !location || !mainService || !subService) {
      setError("Please fill out all fields.");
      setLoading(false);
      return;
    }
    
    // Check if the selected sub-service has a custom description prompt
    const selectedMainService = services.find(s => s.name === mainService);
    const selectedSubService = selectedMainService?.subservices?.find(ss => ss.name === subService);

    const issueDescription = (selectedSubService?.userDescriptionPrompt && description) || selectedSubService?.name;
    if (selectedSubService?.userDescriptionPrompt && !issueDescription) {
        setError("Please provide a description for this service.");
        setLoading(false);
        return;
    }

    try {
      let user;
      const password = Math.random().toString(36).slice(-8); // Generate a random password

      try {
        // Attempt to create a new user
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        user = userCredential.user;
      } catch (err) {
        if (err.code === 'auth/email-already-in-use') {
          // If the user already exists, inform the user and stop the submission.
          setError("An account with this email already exists. Please use the 'User Login / Signup' link to log in to submit a new request.");
          setLoading(false);
          return;
        } else {
          // Handle other errors
          setError(err.message);
          setLoading(false);
          return;
        }
      }
      
      // Now create the user profile in Firestore
      await setDoc(doc(db, "users", user.uid), {
        name,
        phone,
        location,
        role: "user",
        createdAt: serverTimestamp(),
      });

      // Submit the repair request linked to the new user
      await addDoc(collection(db, "requests"), {
        userId: user.uid,
        service: mainService,
        subService: subService,
        description: issueDescription,
        location,
        status: "pending",
        createdAt: serverTimestamp(),
      });

      // Show a message that includes the temporary password
      alert(`Repair request submitted successfully! You have been logged in with your new account. Your temporary password is: ${password}. Please change it in your profile.`);
      setLoading(false);
    } catch (err) {
      console.error("Error submitting request:", err);
      setError("An unexpected error occurred. Please try again.");
      setLoading(false);
    }
  };

  const selectedMainService = services.find(s => s.name === mainService);
  const selectedSubService = selectedMainService?.subservices?.find(ss => ss.name === subService);

  return (
    <div className="p-6 bg-white rounded-lg shadow-md mt-4">
      <h2 className="text-2xl font-bold text-gray-800 mb-4">Create a New Request</h2>
      {error && <div className="p-2 text-sm text-red-700 bg-red-100 rounded-lg mb-4">{error}</div>}
      <form onSubmit={handleSubmitRequest} className="space-y-4">
        <div>
          <label className="block text-sm text-gray-700">Your Name</label>
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 mt-1 border rounded-md" />
        </div>
        <div>
          <label className="block text-sm text-gray-700">Email</label>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 mt-1 border rounded-md" />
        </div>
        <div>
          <label className="block text-sm text-gray-700">Phone</label>
          <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2 mt-1 border rounded-md" />
        </div>
        <div>
          <label className="block text-sm text-gray-700">Location (e.g., Lat/Lng, separated by a comma)</label>
          <input type="text" value={location} onChange={(e) => setLocation(e.target.value)} className="w-full px-3 py-2 mt-1 border rounded-md" />
        </div>
        <div>
          <label className="block text-sm text-gray-700">Main Service</label>
          <select value={mainService} onChange={(e) => setMainService(e.target.value)} className="w-full px-3 py-2 mt-1 border rounded-md">
            {services.map(s => (
              <option key={s.id} value={s.name}>{s.name}</option>
            ))}
          </select>
        </div>
        {selectedMainService?.subservices?.length > 0 && (
          <div>
            <label className="block text-sm text-gray-700">Specific Service</label>
            <select value={subService} onChange={(e) => setSubService(e.target.value)} className="w-full px-3 py-2 mt-1 border rounded-md">
              {selectedMainService.subservices.map((ss, index) => (
                <option key={index} value={ss.name}>{ss.name}</option>
              ))}
            </select>
          </div>
        )}
        {selectedSubService?.userDescriptionPrompt && (
          <div>
            <label className="block text-sm text-gray-700">{selectedSubService.userDescriptionPrompt}</label>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows="3" className="w-full px-3 py-2 mt-1 border rounded-md"></textarea>
          </div>
        )}
        <button type="submit" disabled={loading} className="w-full px-4 py-2 text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors disabled:opacity-50">
          {loading ? 'Submitting...' : 'Submit Request'}
        </button>
      </form>
    </div>
  );
};

// User Flow Components
const UserAuthForm = ({ setView }) => {
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleAuth = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (isRegister) {
        // Register new user
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const { user } = userCredential;
        await setDoc(doc(db, "users", user.uid), {
          role: "user",
          createdAt: serverTimestamp(),
        });
      } else {
        // Login existing user
        await signInWithEmailAndPassword(auth, email, password);
      }
      setView('userDashboard');
    } catch (err) {
      console.error("Auth error:", err);
      setError(err.message);
    }
  };

  return (
    <div className="p-6">
      <h2 className="text-2xl font-semibold text-gray-800 mb-4">{isRegister ? 'User Registration' : 'User Login'}</h2>
      {error && <div className="p-2 text-sm text-red-700 bg-red-100 rounded-lg mb-4">{error}</div>}
      <form onSubmit={handleAuth} className="space-y-4">
        <div>
          <label className="block text-gray-700">Email</label>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 mt-1 border rounded-md" />
        </div>
        <div>
          <label className="block text-gray-700">Password</label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full px-3 py-2 mt-1 border rounded-md" />
        </div>
        <button type="submit" className="w-full px-4 py-2 text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors">
          {isRegister ? 'Register' : 'Login'}
        </button>
      </form>
      <button onClick={() => setIsRegister(!isRegister)} className="mt-4 text-blue-600 hover:underline">
        {isRegister ? 'Already have an account? Login' : 'Need to register?'}
      </button>
    </div>
  );
};

const StarRating = ({ rating, size = 20 }) => {
  const fullStars = Math.floor(rating);
  const halfStar = rating % 1 >= 0.5;
  const emptyStars = 5 - fullStars - (halfStar ? 1 : 0);

  return (
    <div className="flex items-center">
      {[...Array(fullStars)].map((_, i) => (
        <svg key={`full-${i}`} className="text-yellow-400" fill="currentColor" width={size} height={size} viewBox="0 0 24 24">
          <path d="M12 .587l3.668 7.568 8.332 1.151-6.064 5.828 1.48 8.279-7.416-3.908-7.417 3.908 1.481-8.279-6.064-5.828 8.332-1.151z"/>
        </svg>
      ))}
      {halfStar && (
        <svg className="text-yellow-400" fill="currentColor" width={size} height={size} viewBox="0 0 24 24">
          <path d="M12 2.148l2.673 5.488 6.066.881-4.394 4.286 1.039 6.064-5.484-2.885-5.484 2.885 1.039-6.064-4.394-4.286 6.066-.881zM12 15.654v-12.483l3.248 6.674 7.354 1.012-5.323 5.158 1.258 7.341-6.537-3.447v-12.483z"/>
        </svg>
      )}
      {[...Array(emptyStars)].map((_, i) => (
        <svg key={`empty-${i}`} className="text-gray-300" fill="currentColor" width={size} height={size} viewBox="0 0 24 24">
          <path d="M12 .587l3.668 7.568 8.332 1.151-6.064 5.828 1.48 8.279-7.416-3.908-7.417 3.908 1.481-8.279-6.064-5.828 8.332-1.151z"/>
        </svg>
      ))}
    </div>
  );
};


const UserDashboard = ({ user, db, rtdb, handleLogout }) => {
  const [requests, setRequests] = useState([]);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [offers, setOffers] = useState([]);
  const [mechanics, setMechanics] = useState({});
  const [sortOption, setSortOption] = useState('rating');
  const [filterPrice, setFilterPrice] = useState(1000);
  const [showRatingForm, setShowRatingForm] = useState(false);
  const [selectedOffer, setSelectedOffer] = useState(null);
  const [services, setServices] = useState([]);
  const [mainService, setMainService] = useState('');
  const [subService, setSubService] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [showProfile, setShowProfile] = useState(false);

  useEffect(() => {
    // Fetch all services
    const servicesQ = query(collection(db, "services"));
    const unsubscribeServices = onSnapshot(servicesQ, (querySnapshot) => {
      const fetchedServices = [];
      querySnapshot.forEach((doc) => {
        fetchedServices.push({ ...doc.data(), id: doc.id });
      });
      setServices(fetchedServices);
      if (fetchedServices.length > 0) {
        setMainService(fetchedServices[0].name); // Set initial service
      }
    });

    // Fetch all mechanics to get their ratings and locations
    const fetchMechanics = async () => {
      try {
        const mechanicsCollection = collection(db, "mechanics");
        const q = query(mechanicsCollection);
        const querySnapshot = await getDocs(q);
        const mechanicsData = {};
        querySnapshot.forEach((doc) => {
          mechanicsData[doc.id] = doc.data();
        });
        setMechanics(mechanicsData);
      } catch (e) {
        console.error("Error fetching mechanics:", e);
      }
    };
    fetchMechanics();

    // Listen to the user's requests from Firestore
    if (user?.uid) {
      const q = query(collection(db, "requests"), where("userId", "==", user.uid));
      const unsubscribeRequests = onSnapshot(q, (querySnapshot) => {
        const userRequests = [];
        querySnapshot.forEach((doc) => {
          userRequests.push({ ...doc.data(), id: doc.id });
        });
        setRequests(userRequests);
        // Find the request that is completed but not yet rated
        const completedRequest = userRequests.find(req => req.status === 'completed' && !req.rated);
        if (completedRequest) {
          setSelectedRequest(completedRequest);
          setShowRatingForm(true);
        } else if (!selectedRequest && userRequests.length > 0) {
          setSelectedRequest(userRequests[0]);
        }
      }, (error) => {
        console.error("Error listening to user requests:", error);
      });

      return () => {
        unsubscribeServices();
        unsubscribeRequests();
      }
    }
  }, [user, db, selectedRequest]);

  useEffect(() => {
    if (selectedRequest && selectedRequest.status === 'pending') {
      // Listen for real-time offers for the selected request
      const offersRef = ref(rtdb, `offers/${selectedRequest.id}`);
      const unsubscribeOffers = onValue(offersRef, (snapshot) => {
        const data = snapshot.val();
        console.log("Offers data from Realtime DB:", data); // DEBUG
        if (data) {
          const fetchedOffers = Object.keys(data).map(key => ({
            id: key,
            ...data[key],
          }));
          setOffers(fetchedOffers);
        } else {
          setOffers([]);
        }
      }, (error) => {
        console.error("Error listening to offers:", error);
      });
      return () => unsubscribeOffers();
    }
  }, [selectedRequest, rtdb]);
  
  useEffect(() => {
    // Reset subservice when main service changes
    const selectedMainService = services.find(s => s.name === mainService);
    if (selectedMainService?.subservices?.length > 0) {
      setSubService(selectedMainService.subservices[0].name);
    } else {
      setSubService('');
    }
    setDescription('');
  }, [mainService, services]);

  const handleSelectOffer = async (offer) => {
    try {
      // Update the request to mark the offer as selected and include the mechanicId
      const requestRef = doc(db, "requests", selectedRequest.id);
      await updateDoc(requestRef, {
        status: "in_progress",
        selectedOfferId: offer.id,
        mechanicId: offer.mechanicId, // Store mechanicId on the request document
        price: offer.price, // Store the accepted offer price
      });
      alert('Offer selected! The mechanic has been notified.');
      setSelectedOffer(offer);
    } catch (error) {
      console.error("Error selecting offer:", error);
      alert('Failed to select offer.');
    }
  };

  const sortAndFilterOffers = () => {
    let sortedOffers = [...offers];

    // Filter by price
    sortedOffers = sortedOffers.filter(offer => offer.price <= filterPrice);

    // Sort based on the selected option
    sortedOffers.sort((a, b) => {
      const mechanicA = mechanics[a.mechanicId];
      const mechanicB = mechanics[b.mechanicId];
      if (!mechanicA || !mechanicB) return 0;

      if (sortOption === 'rating') {
        const ratingA = mechanicA.rating?.average || 0;
        const ratingB = mechanicB.rating?.average || 0;
        return ratingB - ratingA;
      }
      if (sortOption === 'price') {
        return a.price - b.price;
      }
      if (sortOption === 'distance') {
        const distA = calculateDistance(selectedRequest?.location, mechanicA?.location);
        const distB = calculateDistance(selectedRequest?.location, mechanicB?.location);
        return distA - distB;
      }
      return 0;
    });

    return sortedOffers;
  };

  const sortedOffers = sortAndFilterOffers();
  
  const handleCreateRequest = async (e) => {
    e.preventDefault();
    if (!mainService || !subService) {
      setError("Please select a service and a sub-service.");
      return;
    }
    setError('');

    const selectedMainService = services.find(s => s.name === mainService);
    const selectedSubService = selectedMainService?.subservices?.find(ss => ss.name === subService);

    const issueDescription = (selectedSubService?.userDescriptionPrompt && description) || selectedSubService?.name;
    if (selectedSubService?.userDescriptionPrompt && !issueDescription) {
        setError("Please provide a description for this service.");
        return;
    }

    try {
      // Fetch user's location to include with the request
      const userDoc = await getDoc(doc(db, "users", user.uid));
      if (!userDoc.exists() || !userDoc.data().location) {
        setError("Your location is missing. Please update your profile.");
        return;
      }
      const location = userDoc.data().location;

      await addDoc(collection(db, "requests"), {
        userId: user.uid,
        service: mainService,
        subService: subService,
        description: issueDescription,
        location,
        status: "pending",
        createdAt: serverTimestamp(),
      });
      setMainService(services.length > 0 ? services[0].name : '');
      setSubService('');
      setDescription('');
      alert("Repair request submitted!");
    } catch (err) {
      console.error("Error creating request:", err);
      setError("Failed to create request. Please try again.");
    }
  };
  
  const selectedMainServiceForForm = services.find(s => s.name === mainService);
  const selectedSubServiceForForm = selectedMainServiceForForm?.subservices?.find(ss => ss.name === subService);

  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-2xl font-semibold text-gray-800">Your Dashboard</h2>
        <div className="flex space-x-2">
            <button onClick={() => setShowProfile(!showProfile)} className="px-4 py-2 text-white bg-blue-500 rounded-lg hover:bg-blue-600 transition-colors">
              {showProfile ? 'Hide Profile' : 'My Profile'}
            </button>
            <button onClick={handleLogout} className="px-4 py-2 text-white bg-red-500 rounded-lg hover:bg-red-600 transition-colors">
              Back to Login
            </button>
        </div>
      </div>

      {showProfile && <UserProfile user={user} />}

      <h2 className="text-2xl font-semibold text-gray-800 mb-4 mt-8">Your Repair Requests</h2>
      <div className="mb-8 p-4 bg-gray-100 rounded-lg">
        <h3 className="font-bold mb-2">Create a New Request</h3>
        <form onSubmit={handleCreateRequest} className="flex flex-col space-y-2">
          {error && <div className="p-2 text-sm text-red-700 bg-red-100 rounded-lg">{error}</div>}
          <div className="space-y-2">
            <label className="block text-sm text-gray-700">Main Service</label>
            <select value={mainService} onChange={(e) => setMainService(e.target.value)} className="w-full px-3 py-2 border rounded-md">
              {services.map(s => (
                <option key={s.id} value={s.name}>{s.name}</option>
              ))}
            </select>
          </div>
          {selectedMainServiceForForm?.subservices?.length > 0 && (
            <div className="space-y-2">
              <label className="block text-sm text-gray-700">Specific Service</label>
              <select value={subService} onChange={(e) => setSubService(e.target.value)} className="w-full px-3 py-2 border rounded-md">
                {selectedMainServiceForForm.subservices.map((ss, index) => (
                  <option key={index} value={ss.name}>{ss.name}</option>
                ))}
              </select>
            </div>
          )}
          {selectedSubServiceForForm?.userDescriptionPrompt && (
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows="3"
              placeholder={selectedSubServiceForForm.userDescriptionPrompt}
              className="w-full px-3 py-2 border rounded-md"
            ></textarea>
          )}
          <button type="submit" className="px-4 py-2 text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors">
            Submit Request
          </button>
        </form>
      </div>

      {requests.length === 0 ? (
        <p className="text-gray-600">You have no active requests.</p>
      ) : (
        <div className="space-y-4">
          {requests.map(req => (
            <div key={req.id} onClick={() => setSelectedRequest(req)} className={`p-4 rounded-lg cursor-pointer ${selectedRequest?.id === req.id ? 'bg-blue-100 border-blue-500 border-2' : 'bg-gray-100 border-gray-300 border'}`}>
              <h3 className="font-bold text-lg">{req.service} - {req.subService}</h3>
              <p className="text-sm text-gray-600">Location: {req.location}</p>
              <p className="text-sm text-gray-600">Status: <span className={`font-semibold ${req.status === 'pending' ? 'text-yellow-600' : req.status === 'in_progress' ? 'text-blue-600' : req.status === 'completed' ? 'text-green-600' : 'text-gray-600'}`}>{req.status}</span></p>
            </div>
          ))}
        </div>
      )}

      {selectedRequest && (
        <div className="mt-8">
          <h3 className="text-xl font-bold text-gray-800">Details for this Request</h3>
          <p className="text-sm text-gray-700 mt-2 mb-4">Description: {selectedRequest.description}</p>
          {selectedRequest.status === 'completed' && selectedRequest.rated && (
            <div className="p-4 mt-4 bg-green-100 border border-green-500 rounded-lg">
              <p className="font-semibold text-green-700">Job completed and rated. Thank you for your feedback!</p>
            </div>
          )}
          {showRatingForm && selectedRequest.status === 'completed' && !selectedRequest.rated && (
            <RatingForm
              mechanicId={selectedRequest.mechanicId}
              requestId={selectedRequest.id}
              setShowRatingForm={setShowRatingForm}
              db={db}
            />
          )}

          {selectedRequest.status === 'in_progress' && (
            <div className="p-4 mt-4 bg-blue-100 border border-blue-500 rounded-lg">
              <p className="font-semibold text-blue-700">A mechanic is currently working on this job.</p>
            </div>
          )}
          {selectedRequest.status === 'pending' && (
            <>
              <div className="flex items-center space-x-4 mt-4 mb-4">
                <span className="text-gray-700">Sort by:</span>
                <select value={sortOption} onChange={(e) => setSortOption(e.target.value)} className="p-2 border rounded-md">
                  <option value="rating">Rating</option>
                  <option value="price">Price</option>
                  <option value="distance">Distance</option>
                </select>
                <div className="flex items-center space-x-2">
                  <label htmlFor="price-filter" className="text-gray-700">Max Price: ${filterPrice}</label>
                  <input type="range" id="price-filter" min="0" max="2000" step="50" value={filterPrice} onChange={(e) => setFilterPrice(Number(e.target.value))} className="w-32" />
                </div>
              </div>
              <div className="space-y-2 max-h-60 overflow-y-auto pr-2">
                {sortedOffers.length > 0 ? (
                  sortedOffers.map(offer => {
                    const mechanic = mechanics[offer.mechanicId];
                    if (!mechanic) return null;
                    return (
                      <div key={offer.id} className="p-4 border rounded-lg shadow-sm bg-white flex justify-between items-center">
                        <div>
                          <p className="font-semibold text-lg">{mechanic.workshopName || mechanic.name}</p>
                          <div className="flex items-center">
                            <StarRating rating={mechanic.rating?.average || 0} size={16} />
                            <span className="text-sm text-gray-600 ml-2">({mechanic.rating?.totalVotes || 0} votes)</span>
                          </div>
                          <p className="text-sm text-gray-600">Price: <span className="font-bold text-green-600">${offer.price}</span></p>
                          <p className="text-sm text-gray-600">Est. Time: {offer.estimatedTime}</p>
                          <p className="text-sm text-gray-600">Distance: {calculateDistance(selectedRequest?.location, mechanic?.location).toFixed(1)} km</p>
                        </div>
                        <button onClick={() => handleSelectOffer(offer)} className="px-4 py-2 text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors">
                          Select Offer
                        </button>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-gray-500 text-center">No offers yet.</p>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};

const UserProfile = ({ user }) => {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    if (!newPassword || newPassword.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    try {
      await updatePassword(user, newPassword);
      setMessage('Password updated successfully!');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      console.error("Error updating password:", err);
      setError('Failed to update password. Please try logging in again.');
    }
  };

  return (
    <div className="p-6 bg-gray-100 rounded-lg shadow-md mb-4">
      <h3 className="text-xl font-bold mb-4">Update Your Profile</h3>
      <p className="text-sm text-gray-600 mb-4">You can set a new password here. For security, you may be required to log in again to save the changes.</p>
      {message && <div className="p-2 text-sm text-green-700 bg-green-100 rounded-lg mb-4">{message}</div>}
      {error && <div className="p-2 text-sm text-red-700 bg-red-100 rounded-lg mb-4">{error}</div>}
      <form onSubmit={handleChangePassword} className="space-y-4">
        <div>
          <label className="block text-sm text-gray-700">New Password</label>
          <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full px-3 py-2 mt-1 border rounded-md" />
        </div>
        <div>
          <label className="block text-sm text-gray-700">Confirm New Password</label>
          <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="w-full px-3 py-2 mt-1 border rounded-md" />
        </div>
        <button type="submit" className="w-full px-4 py-2 text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors">
          Change Password
        </button>
      </form>
    </div>
  );
};

const RatingForm = ({ mechanicId, requestId, setShowRatingForm, db }) => {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  const StarInput = ({ selected, onSelect }) => {
    return (
      <svg
        className={`h-8 w-8 cursor-pointer ${selected ? 'text-yellow-400' : 'text-gray-300'}`}
        onClick={onSelect}
        fill="currentColor"
        viewBox="0 0 20 20"
      >
        <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.954 5.996a1 1 0 00.95.69h6.315c.969 0 1.371 1.24.588 1.81l-5.11 3.72a1 1 0 00-.364 1.118l1.954 5.996c.3.921-.755 1.688-1.54 1.118l-5.11-3.72a1 1 0 00-1.175 0l-5.11 3.72c-.784.57-1.838-.197-1.539-1.118l1.954-5.996a1 1 0 00-.364-1.118l-5.11-3.72c-.783-.57-.38-1.81.588-1.81h6.315a1 1 0 00.95-.69l1.954-5.996z" />
      </svg>
    );
  };

  const handleSubmitRating = async (e) => {
    e.preventDefault();
    try {
      const mechanicRef = doc(db, "mechanics", mechanicId);
      const mechanicDoc = await getDoc(mechanicRef);
      if (mechanicDoc.exists()) {
        const mechanicData = mechanicDoc.data();
        const currentRatingData = mechanicData.rating || { average: 0, totalVotes: 0, reviews: [] };

        const newReview = {
          rating,
          comment,
          requestId,
          timestamp: new Date().toISOString(),
        };

        const newReviews = [...currentRatingData.reviews, newReview];
        const newTotalVotes = newReviews.length;
        const totalRatingSum = newReviews.reduce((sum, review) => sum + review.rating, 0);
        const newAverage = totalRatingSum / newTotalVotes;

        // Update the mechanic's rating and reviews
        await updateDoc(mechanicRef, {
          rating: {
            average: newAverage,
            totalVotes: newTotalVotes,
            reviews: newReviews,
          },
        });

        // Mark the request as rated so the form doesn't show again
        const requestRef = doc(db, "requests", requestId);
        await updateDoc(requestRef, {
          rated: true,
        });

        alert('Rating submitted successfully!');
        setShowRatingForm(false);
      }
    } catch (error) {
      console.error("Error submitting rating:", error);
      alert('Failed to submit rating.');
    }
  };

  return (
    <div className="p-4 mt-4 border rounded-lg bg-gray-50">
      <h4 className="font-bold text-lg mb-2">Rate this Mechanic</h4>
      <form onSubmit={handleSubmitRating} className="space-y-4">
        <div>
          <label className="block text-sm text-gray-700">Overall Rating</label>
          <div className="flex space-x-1 mt-1">
            {[1, 2, 3, 4, 5].map(star => (
              <StarInput key={star} selected={star <= rating} onSelect={() => setRating(star)} />
            ))}
          </div>
        </div>
        <div>
          <label className="block text-sm text-gray-700">Comment</label>
          <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows="2" className="w-full px-3 py-2 mt-1 border rounded-md"></textarea>
        </div>
        <button type="submit" className="w-full px-4 py-2 text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors">
          Submit Rating
        </button>
        <button onClick={() => setShowRatingForm(false)} className="w-full px-4 py-2 text-gray-700 border border-gray-400 rounded-md hover:bg-gray-100 transition-colors">
          Cancel
        </button>
      </form>
    </div>
  );
};

const ConfirmationModal = ({ isOpen, message, onConfirm, onCancel }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-gray-600 bg-opacity-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg p-6 shadow-xl max-w-sm w-full">
        <h4 className="text-lg font-bold mb-4">Confirm Action</h4>
        <p className="text-gray-700 mb-6">{message}</p>
        <div className="flex justify-end space-x-2">
          <button onClick={onCancel} className="px-4 py-2 text-gray-700 border border-gray-300 rounded-md hover:bg-gray-100 transition-colors">
            Cancel
          </button>
          <button onClick={onConfirm} className="px-4 py-2 text-white bg-green-500 rounded-md hover:bg-green-600 transition-colors">
            Confirm
          </button>
        </div>
      </div>
    </div>
  );
};


// Mechanic Flow Components
const MechanicAuthForm = ({ setView }) => {
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState('');
  const [workshopName, setWorkshopName] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');
  const [address, setAddress] = useState('');
  const [workHours, setWorkHours] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleAuth = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (isRegister) {
        // Register new mechanic
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const { user } = userCredential;
        // Sample reviews to pre-populate the profile
        const sampleReviews = [
          {
            rating: 5,
            comment: "Excellent service, very professional and quick.",
            requestId: "sample-1",
            timestamp: new Date().toISOString(),
          },
          {
            rating: 4,
            comment: "Great communication and fair pricing. Highly recommended!",
            requestId: "sample-2",
            timestamp: new Date().toISOString(),
          },
        ];
        
        // Calculate initial average rating from sample reviews
        const totalRatingSum = sampleReviews.reduce((sum, review) => sum + review.rating, 0);
        const initialAverage = totalRatingSum / sampleReviews.length;

        await setDoc(doc(db, "mechanics", user.uid), {
          name,
          workshopName,
          phone,
          location,
          address,
          workHours,
          role: "mechanic",
          rating: {
            average: initialAverage,
            totalVotes: sampleReviews.length,
            reviews: sampleReviews,
          },
          createdAt: serverTimestamp(),
        });
      } else {
        // Login existing mechanic
        await signInWithEmailAndPassword(auth, email, password);
      }
      setView('mechanicDashboard');
    } catch (err) {
      console.error("Auth error:", err);
      setError(err.message);
    }
  };

  return (
    <div className="p-6">
      <h2 className="text-2xl font-semibold text-gray-800 mb-4">{isRegister ? 'Mechanic Registration' : 'Mechanic Login'}</h2>
      {error && <div className="p-2 text-sm text-red-700 bg-red-100 rounded-lg mb-4">{error}</div>}
      <form onSubmit={handleAuth} className="space-y-4">
        {isRegister && (
          <>
            <div>
              <label className="block text-gray-700">Your Name</label>
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 mt-1 border rounded-md" />
            </div>
            <div>
              <label className="block text-gray-700">Workshop Name</label>
              <input type="text" value={workshopName} onChange={(e) => setWorkshopName(e.target.value)} className="w-full px-3 py-2 mt-1 border rounded-md" />
            </div>
            <div>
              <label className="block text-gray-700">Phone</label>
              <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2 mt-1 border rounded-md" />
            </div>
            <div>
              <label className="block text-sm text-gray-700">Location (e.g., Lat/Lng, separated by a comma)</label>
              <input type="text" value={location} onChange={(e) => setLocation(e.target.value)} className="w-full px-3 py-2 mt-1 border rounded-md" />
            </div>
            <div>
              <label className="block text-sm text-gray-700">Address</label>
              <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} className="w-full px-3 py-2 mt-1 border rounded-md" />
            </div>
            <div>
              <label className="block text-sm text-gray-700">Work Hours (e.g., Mon-Fri, 9am-5pm)</label>
              <input type="text" value={workHours} onChange={(e) => setWorkHours(e.target.value)} className="w-full px-3 py-2 mt-1 border rounded-md" />
            </div>
          </>
        )}
        <div>
          <label className="block text-gray-700">Email</label>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 mt-1 border rounded-md" />
        </div>
        <div>
          <label className="block text-gray-700">Password</label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full px-3 py-2 mt-1 border rounded-md" />
        </div>
        <button type="submit" className="w-full px-4 py-2 text-white bg-green-600 rounded-md hover:bg-green-700 transition-colors">
          {isRegister ? 'Register' : 'Login'}
        </button>
      </form>
      <button onClick={() => setIsRegister(!isRegister)} className="mt-4 text-blue-600 hover:underline">
        {isRegister ? 'Already have an account? Login' : 'Need to register?'}
      </button>
    </div>
  );
};

const AdminAuthForm = ({ setView }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const adminCredential = await signInWithEmailAndPassword(auth, email, password);
      // For this simplified example, we'll assume a successful login means it's an admin.
      // In a real-world app, you'd check the user's role here again.
      const adminDoc = await getDoc(doc(db, "admins", adminCredential.user.uid));
      if (adminDoc.exists()) {
        setView('adminDashboard');
      } else {
        await signOut(auth); // Log out if not an admin
        setError("You do not have admin privileges.");
      }
    } catch (err) {
      console.error("Admin login error:", err);
      setError("Invalid email or password.");
    }
  };

  return (
    <div className="p-6">
      <h2 className="text-2xl font-semibold text-gray-800 mb-4">Admin Login</h2>
      {error && <div className="p-2 text-sm text-red-700 bg-red-100 rounded-lg mb-4">{error}</div>}
      <form onSubmit={handleLogin} className="space-y-4">
        <div>
          <label className="block text-gray-700">Email</label>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 mt-1 border rounded-md" />
        </div>
        <div>
          <label className="block text-gray-700">Password</label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full px-3 py-2 mt-1 border rounded-md" />
        </div>
        <button type="submit" className="w-full px-4 py-2 text-white bg-green-600 rounded-md hover:bg-green-700 transition-colors">
          Login as Admin
        </button>
      </form>
    </div>
  );
};

const AdminDashboard = ({ user, db, handleLogout }) => {
  const [services, setServices] = useState([]);
  const [serviceName, setServiceName] = useState('');
  const [selectedService, setSelectedService] = useState('');
  const [subServiceName, setSubServiceName] = useState('');
  const [userDescriptionPrompt, setUserDescriptionPrompt] = useState('');
  const [analytics, setAnalytics] = useState({ mechanics: {}, users: {} });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Listen for real-time updates to services
    const qServices = query(collection(db, "services"));
    const unsubscribeServices = onSnapshot(qServices, (querySnapshot) => {
      const fetchedServices = [];
      querySnapshot.forEach((doc) => {
        fetchedServices.push({ ...doc.data(), id: doc.id });
      });
      setServices(fetchedServices);
      if (fetchedServices.length > 0 && !selectedService) {
        setSelectedService(fetchedServices[0].id);
      }
    });
    
    // Fetch and calculate analytics data
    const fetchAnalytics = async () => {
      setLoading(true);
      try {
        // Fetch all requests
        const requestsRef = collection(db, "requests");
        const requestsSnap = await getDocs(requestsRef);
        
        // Fetch all mechanics
        const mechanicsRef = collection(db, "mechanics");
        const mechanicsSnap = await getDocs(mechanicsRef);
        const mechanicsData = {};
        mechanicsSnap.forEach(doc => {
          mechanicsData[doc.id] = doc.data();
        });
        
        // Fetch all users
        const usersRef = collection(db, "users");
        const usersSnap = await getDocs(usersRef);
        const usersData = {};
        usersSnap.forEach(doc => {
          usersData[doc.id] = doc.data();
        });

        const mechanicStats = {};
        const userOfferHistory = {};

        // Process requests
        for (const doc of requestsSnap.docs) {
          const req = { ...doc.data(), id: doc.id };
          if (req.status === "in_progress" || req.status === "completed") {
            const mechanicId = req.mechanicId;
            const offerPrice = req.price || 0; // The price stored when the offer was accepted
            
            // Update mechanic stats
            if (!mechanicStats[mechanicId]) {
              mechanicStats[mechanicId] = { acceptedOffers: 0, totalEarnings: 0, name: mechanicsData[mechanicId]?.name || 'N/A' };
            }
            mechanicStats[mechanicId].acceptedOffers++;
            mechanicStats[mechanicId].totalEarnings += offerPrice;
            
            // Update user offer history
            const userId = req.userId;
            if (!userOfferHistory[userId]) {
              userOfferHistory[userId] = { name: usersData[userId]?.name || 'N/A', offers: [] };
            }
            userOfferHistory[userId].offers.push({
              requestId: req.id,
              service: `${req.service} - ${req.subService}`,
              mechanicName: mechanicStats[mechanicId]?.name,
              price: offerPrice,
              status: req.status,
            });
          }
        }
        
        setAnalytics({ mechanics: mechanicStats, users: userOfferHistory });
        setLoading(false);
      } catch (error) {
        console.error("Error fetching analytics:", error);
        setLoading(false);
      }
    };
    
    fetchAnalytics();
    
    // Cleanup subscriptions
    return () => unsubscribeServices();
  }, [db, selectedService]);
  
  const handleAddMainService = async (e) => {
    e.preventDefault();
    if (!serviceName) {
      alert("Please provide a service name.");
      return;
    }
    
    try {
      await addDoc(collection(db, "services"), {
        name: serviceName,
        subservices: [],
      });
      setServiceName('');
      alert('Main service added successfully!');
    } catch (error) {
      console.error("Error adding service:", error);
      alert('Failed to add service.');
    }
  };

  const handleAddSubService = async (e) => {
    e.preventDefault();
    if (!selectedService || !subServiceName) {
      alert("Please select a main service and provide a sub-service name.");
      return;
    }

    try {
      const serviceRef = doc(db, "services", selectedService);
      const serviceDoc = await getDoc(serviceRef);
      if (serviceDoc.exists()) {
        const currentSubservices = serviceDoc.data().subservices || [];
        const newSubservices = [...currentSubservices, { name: subServiceName, userDescriptionPrompt }];
        await updateDoc(serviceRef, {
          subservices: newSubservices
        });
        setSubServiceName('');
        setUserDescriptionPrompt('');
        alert('Sub-service added successfully!');
      }
    } catch (error) {
      console.error("Error adding sub-service:", error);
      alert('Failed to add sub-service.');
    }
  };

  const handleDeleteService = async (serviceId) => {
    try {
      await deleteDoc(doc(db, "services", serviceId));
      alert('Service deleted successfully.');
    } catch (error) {
      console.error("Error deleting service:", error);
      alert('Failed to delete service.');
    }
  };

  const handleDeleteSubService = async (mainServiceId, subServiceIndex) => {
    try {
      const serviceRef = doc(db, "services", mainServiceId);
      const serviceDoc = await getDoc(serviceRef);
      if (serviceDoc.exists()) {
        const currentSubservices = serviceDoc.data().subservices || [];
        const newSubservices = currentSubservices.filter((_, index) => index !== subServiceIndex);
        await updateDoc(serviceRef, {
          subservices: newSubservices
        });
        alert('Sub-service deleted successfully.');
      }
    } catch (error) {
      console.error("Error deleting sub-service:", error);
      alert('Failed to delete sub-service.');
    }
  };

  const selectedServiceData = services.find(s => s.id === selectedService);

  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-2xl font-semibold text-gray-800">Admin Dashboard</h2>
        <button onClick={handleLogout} className="px-4 py-2 text-white bg-red-500 rounded-lg hover:bg-red-600 transition-colors">
          Logout
        </button>
      </div>

      <div className="p-6 bg-gray-100 rounded-lg shadow-md mb-8">
        <h3 className="text-xl font-bold mb-4">Manage Services</h3>
        
        {/* Add Main Service */}
        <div className="mb-6 p-4 bg-white rounded-lg border">
          <h4 className="font-semibold text-lg mb-2">Add New Main Service</h4>
          <form onSubmit={handleAddMainService} className="flex space-x-2">
            <input type="text" value={serviceName} onChange={(e) => setServiceName(e.target.value)} placeholder="Main Service Name" className="flex-grow px-3 py-2 border rounded-md" required />
            <button type="submit" className="px-4 py-2 text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors">Add</button>
          </form>
        </div>

        {/* Manage Sub-services */}
        <div className="p-4 bg-white rounded-lg border">
          <h4 className="font-semibold text-lg mb-2">Manage Sub-services</h4>
          <div className="mb-4">
            <label className="block text-sm text-gray-700">Select Main Service</label>
            <select value={selectedService} onChange={(e) => setSelectedService(e.target.value)} className="w-full px-3 py-2 mt-1 border rounded-md">
              {services.map(s => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>

          <form onSubmit={handleAddSubService} className="space-y-2 mb-4">
            <h5 className="font-medium">Add New Sub-service</h5>
            <input type="text" value={subServiceName} onChange={(e) => setSubServiceName(e.target.value)} placeholder="Sub-service Name" className="w-full px-3 py-2 border rounded-md" required />
            <textarea value={userDescriptionPrompt} onChange={(e) => setUserDescriptionPrompt(e.target.value)} placeholder="User description prompt (optional)" rows="2" className="w-full px-3 py-2 border rounded-md"></textarea>
            <button type="submit" className="w-full px-4 py-2 text-white bg-green-600 rounded-md hover:bg-green-700 transition-colors">Add Sub-service</button>
          </form>

          {/* List all services with their sub-services */}
          <div className="space-y-2 max-h-40 overflow-y-auto">
            {services.map(s => (
              <div key={s.id} className="p-3 bg-gray-50 border rounded-md">
                <div className="flex justify-between items-center">
                  <span className="font-semibold">{s.name}</span>
                  <button onClick={() => handleDeleteService(s.id)} className="text-sm text-red-500 hover:text-red-700">Delete</button>
                </div>
                {s.subservices?.length > 0 && (
                  <ul className="mt-2 text-sm list-disc list-inside">
                    {s.subservices.map((ss, index) => (
                      <li key={index} className="flex justify-between items-center my-1">
                        <span>{ss.name}</span>
                        <button onClick={() => handleDeleteSubService(s.id, index)} className="text-xs text-red-500 hover:text-red-700">Remove</button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
      
      <div className="p-6 bg-gray-100 rounded-lg shadow-md">
        <h3 className="text-xl font-bold mb-4">Analytics</h3>
        {loading ? (
          <p>Loading analytics...</p>
        ) : (
          <div className="space-y-6">
            <div>
              <h4 className="font-semibold text-lg mb-2">Mechanic Performance</h4>
              <div className="space-y-2">
                {Object.entries(analytics.mechanics).length > 0 ? (
                  Object.entries(analytics.mechanics).map(([id, data]) => (
                    <div key={id} className="p-3 bg-white border rounded-md">
                      <p className="font-medium">{data.name}</p>
                      <p className="text-sm text-gray-600">Accepted Offers: <span className="font-bold">{data.acceptedOffers}</span></p>
                      <p className="text-sm text-gray-600">Total Earnings: <span className="font-bold text-green-600">${data.totalEarnings.toFixed(2)}</span></p>
                    </div>
                  ))
                ) : (
                  <p className="text-gray-500">No mechanics have accepted offers yet.</p>
                )}
              </div>
            </div>
            
            <div>
              <h4 className="font-semibold text-lg mb-2">User Offer History</h4>
              <div className="space-y-2">
                {Object.entries(analytics.users).length > 0 ? (
                  Object.entries(analytics.users).map(([id, data]) => (
                    <div key={id} className="p-3 bg-white border rounded-md">
                      <p className="font-medium">{data.name}</p>
                      <ul className="list-disc list-inside text-sm text-gray-600">
                        {data.offers.map((offer, index) => (
                          <li key={index}>
                            <span className="font-semibold">{offer.service}</span> job accepted by <span className="font-semibold">{offer.mechanicName}</span> for <span className="font-bold text-green-600">${offer.price.toFixed(2)}</span>.
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))
                ) : (
                  <p className="text-gray-500">No users have received offers yet.</p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// MODIFIED: MechanicProfile component with horizontal scrolling for reviews
const MechanicProfile = ({ mechanicData, onEdit }) => {
  const { workshopName, name, rating, logoUrl, workHours, phone, address } = mechanicData;
  const reviews = rating?.reviews || [];

  return (
    <div className="p-6 bg-gray-100 rounded-lg shadow-md mb-4">
      {/* Top container for profile info */}
      <div className="p-4 bg-white rounded-lg shadow-sm border mb-4">
        <div className="flex justify-between items-center mb-4">
          <div className="flex items-center">
            {/* Display logo if available, otherwise show placeholder */}
            {logoUrl ? (
              <img src={logoUrl} alt="Workshop Logo" className="w-16 h-16 rounded-full object-cover mr-4 border" />
            ) : (
              <div className="w-16 h-16 bg-gray-200 rounded-full flex items-center justify-center mr-4">
                <svg className="w-10 h-10 text-gray-400" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 15h2v-6h-2v6zm0-8h2V7h-2v2z"/>
                </svg>
              </div>
            )}
            <div>
              <h3 className="text-xl font-bold">{workshopName || 'N/A'}</h3>
              <p className="text-sm text-gray-600">Owner: {name}</p>
              <div className="flex items-center">
                <StarRating rating={rating?.average || 0} size={16} />
                <span className="text-sm text-gray-600 ml-2">({rating?.totalVotes || 0} reviews)</span>
              </div>
            </div>
          </div>
          <button onClick={onEdit} className="px-4 py-2 text-white bg-blue-500 rounded-lg hover:bg-blue-600 transition-colors">
            Edit Profile
          </button>
        </div>
      </div>

      {/* Container for work information */}
      <div className="p-4 bg-white rounded-lg shadow-sm border mb-4">
        <h4 className="font-bold text-lg mb-2">Work Information</h4>
        <div className="text-sm text-gray-700 space-y-1">
          <p>Address: {address || 'N/A'}</p>
          <p>Phone: {phone || 'N/A'}</p>
          <p>Work Hours: {workHours || 'N/A'}</p>
        </div>
      </div>

      {/* New container for customer reviews with horizontal scrolling */}
      <div className="p-4 bg-white rounded-lg shadow-sm border">
        <h4 className="font-bold text-lg mb-2">Customer Reviews</h4>
        {reviews?.length > 0 ? (
          <div className="flex flex-row space-x-4 overflow-x-auto pb-4 scroll-smooth scrollbar-hide">
            {reviews.map((review, index) => (
              <div key={index} className="flex-none w-64 p-4 bg-gray-50 rounded-lg border shadow-sm">
                <div className="flex justify-between items-center mb-2">
                  <StarRating rating={review.rating || 0} size={16} />
                </div>
                <p className="text-gray-800 italic">"{review.comment}"</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-gray-500 italic text-center">No reviews yet.</p>
        )}
      </div>
    </div>
  );
};

const MechanicDashboard = ({ user, db, rtdb, handleLogout }) => {
  const [pendingRequests, setPendingRequests] = useState([]);
  const [inProgressRequests, setInProgressRequests] = useState([]);
  const [mechanicData, setMechanicData] = useState(null);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [offerPrice, setOfferPrice] = useState('');
  const [offerTime, setOfferTime] = useState('');
  const [offerNote, setOfferNote] = useState('');
  const [sortOption, setSortOption] = useState('distance');
  const [showProfile, setShowProfile] = useState(false);
  const [showEditProfile, setShowEditProfile] = useState(false);
  const [users, setUsers] = useState({});

  // State for the confirmation modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalRequest, setModalRequest] = useState(null);

  useEffect(() => {
    // Listen for real-time updates to the mechanic's own data
    if (user?.uid) {
      const mechanicRef = doc(db, "mechanics", user.uid);
      const unsubscribeMechanic = onSnapshot(mechanicRef, (docSnap) => {
        if (docSnap.exists()) {
          setMechanicData(docSnap.data());
        }
      }, (error) => {
        console.error("Error listening to mechanic data:", error);
      });

      // Listen to all pending requests
      const qPending = query(collection(db, "requests"), where("status", "==", "pending"));
      const unsubscribePendingRequests = onSnapshot(qPending, (querySnapshot) => {
        const pendingReqs = [];
        querySnapshot.forEach((doc) => {
          pendingReqs.push({ ...doc.data(), id: doc.id });
        });
        setPendingRequests(pendingReqs);
      }, (error) => {
        console.error("Error listening to pending requests:", error);
      });

      // Listen to in-progress requests assigned to this mechanic
      const qInProgress = query(collection(db, "requests"), where("status", "==", "in_progress"), where("mechanicId", "==", user.uid));
      const unsubscribeInProgressRequests = onSnapshot(qInProgress, (querySnapshot) => {
        const inProgressReqs = [];
        querySnapshot.forEach((doc) => {
          inProgressReqs.push({ ...doc.data(), id: doc.id });
        });
        setInProgressRequests(inProgressReqs);
      }, (error) => {
        console.error("Error listening to in-progress requests:", error);
      });
      
      // Fetch all users once for displaying their names
      const fetchUsers = async () => {
        try {
          const usersCollection = collection(db, "users");
          const querySnapshot = await getDocs(usersCollection);
          const usersData = {};
          querySnapshot.forEach((doc) => {
            usersData[doc.id] = doc.data();
          });
          setUsers(usersData);
        } catch (e) {
          console.error("Error fetching users:", e);
        }
      };
      fetchUsers();

      return () => {
        unsubscribeMechanic();
        unsubscribePendingRequests();
        unsubscribeInProgressRequests();
      };
    }
  }, [user, db]);

  // Function to handle saving profile edits
  const handleSaveProfile = async (updatedData) => {
    try {
      const mechanicRef = doc(db, "mechanics", user.uid);
      await updateDoc(mechanicRef, updatedData);
      alert('Profile updated successfully!');
      setShowEditProfile(false);
    } catch (error) {
      console.error("Error updating profile:", error);
      alert('Failed to update profile.');
    }
  };

  const handleSendOffer = async (e) => {
    e.preventDefault();
    if (!selectedRequest || !offerPrice || !offerTime) return;

    try {
      const offersRef = ref(rtdb, `offers/${selectedRequest.id}`);
      await push(offersRef, {
        mechanicId: user.uid,
        price: Number(offerPrice),
        estimatedTime: offerTime,
        note: offerNote,
        createdAt: serverTimestamp(),
      });
      alert('Offer sent successfully!');
      setSelectedRequest(null); // Clear selected request after sending offer
      setOfferPrice(''); // Reset form fields
      setOfferTime('');
      setOfferNote('');
    } catch (error) {
      console.error("Error sending offer:", error);
      alert('Failed to send offer.');
    }
  };
  
  // New function to handle the modal trigger
  const handleMarkAsCompleteClick = (request) => {
    setModalRequest(request);
    setIsModalOpen(true);
  };
  
  // New function to handle the actual database update
  const handleMarkAsCompleteConfirmed = async () => {
    if (!modalRequest) return;

    try {
      const requestRef = doc(db, "requests", modalRequest.id);
      await updateDoc(requestRef, {
        status: "completed",
      });
      alert('Job marked as completed. The customer has been notified.');
    } catch (error) {
      console.error("Error marking job as complete:", error);
      alert('Failed to mark job as complete.');
    } finally {
      // Always close the modal and reset state
      setIsModalOpen(false);
      setModalRequest(null);
    }
  };

  const sortRequests = (requestsToSort) => {
    if (!mechanicData || !mechanicData.location) return requestsToSort;
    const sortedRequests = [...requestsToSort];
    const mechanicLocation = mechanicData.location;

    sortedRequests.sort((a, b) => {
      const distA = calculateDistance(mechanicLocation, a.location);
      const distB = calculateDistance(mechanicLocation, b.location);

      if (sortOption === 'distance') {
        return distA - distB;
      }
      return 0;
    });
    return sortedRequests;
  };

  const sortedPendingRequests = sortRequests(pendingRequests);

  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-2xl font-semibold text-gray-800">Mechanic Dashboard</h2>
        <div className="flex space-x-2">
            <button onClick={() => setShowProfile(!showProfile)} className="px-4 py-2 text-white bg-blue-500 rounded-lg hover:bg-blue-600 transition-colors">
              {showProfile ? 'Hide Profile' : 'My Profile'}
            </button>
            <button onClick={handleLogout} className="px-4 py-2 text-white bg-red-500 rounded-lg hover:bg-red-600 transition-colors">
              Back to Login
            </button>
        </div>
      </div>
      
      {/* Conditional rendering for profile view or edit form */}
      {showProfile && mechanicData && (
        <div className="mb-4">
          {showEditProfile ? (
            <MechanicProfileEdit
              mechanicData={mechanicData}
              onSave={handleSaveProfile}
              onCancel={() => setShowEditProfile(false)}
            />
          ) : (
            <MechanicProfile mechanicData={mechanicData} onEdit={() => setShowEditProfile(true)} />
          )}
        </div>
      )}
      
      {/* In-progress Requests Section */}
      <h3 className="text-xl font-bold text-gray-800 mb-2">In-Progress Requests</h3>
      <div className="space-y-4 mb-8 max-h-60 overflow-y-auto pr-2">
        {inProgressRequests.length > 0 ? (
          inProgressRequests.map(req => (
            <div key={req.id} className="p-4 rounded-lg bg-blue-100 border-blue-500 border-2">
              <p className="font-bold text-lg">{req.service} - {req.subService}</p>
              <p className="text-sm text-gray-600">Customer: {users[req.userId]?.name || 'N/A'}</p>
              <p className="text-sm text-gray-600">Description: {req.description}</p>
              <button onClick={() => handleMarkAsCompleteClick(req)} className="mt-2 px-4 py-2 text-sm text-white bg-green-500 rounded-md hover:bg-green-600 transition-colors">
                Mark as Complete
              </button>
            </div>
          ))
        ) : (
          <p className="text-gray-500 text-center">No jobs currently in progress.</p>
        )}
      </div>

      {/* Confirmation Modal */}
      <ConfirmationModal
        isOpen={isModalOpen}
        message={`Are you sure you want to mark the job for ${users[modalRequest?.userId]?.name || 'this customer'} as complete?`}
        onConfirm={handleMarkAsCompleteConfirmed}
        onCancel={() => setIsModalOpen(false)}
      />

      {/* Pending Requests Section */}
      <h3 className="text-xl font-bold text-gray-800 mb-2">New Repair Requests</h3>
      <div className="flex items-center space-x-4 mb-4">
        <span className="text-gray-700">Sort by:</span>
        <select value={sortOption} onChange={(e) => setSortOption(e.target.value)} className="p-2 border rounded-md">
          <option value="distance">Distance</option>
        </select>
      </div>

      <div className="space-y-4 max-h-60 overflow-y-auto pr-2">
        {sortedPendingRequests.length > 0 ? (
          sortedPendingRequests.map(req => (
            <div key={req.id} onClick={() => setSelectedRequest(req)} className={`p-4 rounded-lg cursor-pointer ${selectedRequest?.id === req.id ? 'bg-blue-100 border-blue-500 border-2' : 'bg-gray-100 border-gray-300 border'}`}>
              <p className="font-bold text-lg">{req.service} - {req.subService}</p>
              <p className="text-sm text-gray-600">Location: {req.location}</p>
              {mechanicData && mechanicData.location && (
                <p className="text-sm text-gray-600">Distance: {calculateDistance(mechanicData.location, req.location).toFixed(1)} km</p>
              )}
            </div>
          ))
        ) : (
          <p className="text-gray-500 text-center">No new requests at the moment.</p>
        )}
      </div>

      {selectedRequest && (
        <div className="mt-8 p-4 bg-gray-50 rounded-lg border">
          <h4 className="font-bold text-lg mb-2">Send an Offer to this Request</h4>
          <p className="text-sm text-gray-700 mb-4">Request ID: {selectedRequest.id}</p>
          <p className="text-sm text-gray-700 mb-4">Service: <span className="font-semibold">{selectedRequest.service} - {selectedRequest.subService}</span></p>
          {selectedRequest.description && <p className="text-sm text-gray-700 mb-4">Description: {selectedRequest.description}</p>}
          <form onSubmit={handleSendOffer} className="space-y-4">
            <div>
              <label className="block text-gray-700">Price (in $)</label>
              <input type="number" value={offerPrice} onChange={(e) => setOfferPrice(e.target.value)} className="w-full px-3 py-2 mt-1 border rounded-md" required />
            </div>
            <div>
              <label className="block text-gray-700">Estimated Time</label>
              <input type="text" value={offerTime} onChange={(e) => setOfferTime(e.target.value)} className="w-full px-3 py-2 mt-1 border rounded-md" placeholder="e.g., 2-3 hours" required />
            </div>
            <div>
              <label className="block text-gray-700">Note (Optional)</label>
              <textarea value={offerNote} onChange={(e) => setOfferNote(e.target.value)} rows="2" className="w-full px-3 py-2 mt-1 border rounded-md"></textarea>
            </div>
            <button type="submit" className="w-full px-4 py-2 text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors">
              Send Offer
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

// New component for editing a mechanic's profile
const MechanicProfileEdit = ({ mechanicData, onSave, onCancel }) => {
  const [newWorkHours, setNewWorkHours] = useState(mechanicData.workHours || '');
  const [newWorkshopName, setNewWorkshopName] = useState(mechanicData.workshopName || '');
  const [newPhone, setNewPhone] = useState(mechanicData.phone || '');
  const [newLocation, setNewLocation] = useState(mechanicData.location || '');
  const [newAddress, setNewAddress] = useState(mechanicData.address || '');
  const [newLogoUrl, setNewLogoUrl] = useState(mechanicData.logoUrl || '');

  // Function to handle file selection and convert to base64
  const handleLogoUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setNewLogoUrl(reader.result); // This is the base64 string
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave({
      workHours: newWorkHours,
      workshopName: newWorkshopName,
      phone: newPhone,
      location: newLocation,
      address: newAddress,
      logoUrl: newLogoUrl,
    });
  };

  return (
    <div className="p-6 bg-gray-100 rounded-lg shadow-md mb-4">
      <h3 className="text-xl font-bold mb-4">Edit Your Profile</h3>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm text-gray-700">Workshop Name</label>
          <input type="text" value={newWorkshopName} onChange={(e) => setNewWorkshopName(e.target.value)} className="w-full px-3 py-2 mt-1 border rounded-md" />
        </div>
        <div>
          <label className="block text-sm text-gray-700">Phone</label>
          <input type="tel" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} className="w-full px-3 py-2 mt-1 border rounded-md" />
        </div>
        <div>
          <label className="block text-sm text-gray-700">Location (e.g., Lat/Lng, separated by a comma)</label>
          <input type="text" value={newLocation} onChange={(e) => setNewLocation(e.target.value)} className="w-full px-3 py-2 mt-1 border rounded-md" />
        </div>
        <div>
          <label className="block text-sm text-gray-700">Address</label>
          <input type="text" value={newAddress} onChange={(e) => setNewAddress(e.target.value)} className="w-full px-3 py-2 mt-1 border rounded-md" />
        </div>
        <div>
          <label className="block text-sm text-gray-700">Work Hours (e.g., Mon-Fri, 9am-5pm)</label>
          <input type="text" value={newWorkHours} onChange={(e) => setNewWorkHours(e.target.value)} className="w-full px-3 py-2 mt-1 border rounded-md" />
        </div>
        <div>
          <label className="block text-sm text-gray-700">Upload Logo</label>
          <input type="file" onChange={handleLogoUpload} accept="image/*" className="w-full px-3 py-2 mt-1 border rounded-md" />
          {newLogoUrl && (
            <div className="mt-2 flex items-center">
              <img src={newLogoUrl} alt="New Logo Preview" className="w-12 h-12 rounded-full object-cover mr-2 border" />
              <span className="text-sm text-gray-500">Logo preview</span>
            </div>
          )}
        </div>
        <div className="flex justify-end space-x-2">
          <button type="button" onClick={onCancel} className="px-4 py-2 text-gray-700 border border-gray-400 rounded-md hover:bg-gray-200 transition-colors">
            Cancel
          </button>
          <button type="submit" className="px-4 py-2 text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors">
            Save Changes
          </button>
        </div>
      </form>
    </div>
  );
};

export default App;
