const express = require('express');
const cors = require('cors');
require('dotenv').config();
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const admin = require("firebase-admin");
const serviceAccount = require("./firebase-adminsdk");

const app = express()
const port = process.env.PORT || 3000;
app.use(express.json());
app.use(cors())

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.qs97klu.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  }
});


admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});


const verifyFirebaseToken = async (req, res, next) => {
  const authHeader = req.headers?.authorization;
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).send({ message: 'Unauthorized access' });
  }

  const token = authHeader.split(' ')[1];
  
  try {
    const decoded = await admin.auth().verifyIdToken(token);
    console.log('Token verified successfully', decoded);
    req.decoded = decoded;
    next();
  } catch (error) {
    console.error('Error verifying token:', error);
    return res.status(401).send({ message: 'Unauthorized access' });
  }
};

async function run() {
  try {
    // Connect the client to the server
    // await client.connect();

    const booksCollection = client.db('virtual_bookshelf').collection('books');
    const userCollection = client.db('virtual_bookshelf').collection('users');
    const reviewsCollection = client.db('virtual_bookshelf').collection('reviews');

    
   app.get("/books", async(req, res) => {
  try {
    const { search, status, category } = req.query;
    let query = {};   
    
    if (search) {
      query.$or = [
        { book_title: { $regex: search, $options: 'i' } },
        { book_author: { $regex: search, $options: 'i' } }
      ];
    } 
    
    if (status) {
      query.reading_status = status;
    }
    
    if (category) {
      query.book_category = category;
    }
    
    const cursor = booksCollection.find(query);
    const result = await cursor.toArray();
    res.send(result);
   } catch (error) {
    console.error("Error fetching books:", error);
    res.status(500).send({ error: "Failed to fetch books." });
  }
})
    app.get('/books/:id', async(req, res) => {
      const id = req.params.id;
      const query = {_id: new ObjectId(id)}
      const result = await booksCollection.findOne(query);
      res.send(result)
    })

    app.get('/books/email/:email', async (req, res) => {
      const email = req.params.email;
      const query = { userEmail: email };
      const result = await booksCollection.find(query).toArray();
      res.send(result);
    });

// Updated upvote endpoint in index.js
// Updated upvote endpoint - replace the existing one in index.js
app.post('/books/:id/upvote', verifyFirebaseToken, async (req, res) => {
  try {
    const bookId = req.params.id;
    const userEmail = req.decoded.email;
    const { userName } = req.body;
    
    console.log('Upvote request:', { bookId, userEmail, userName });
    
    const book = await booksCollection.findOne({ _id: new ObjectId(bookId) });
    
    if (!book) {
      return res.status(404).json({ 
        success: false,
        error: "Book not found" 
      });
    }
    
    // Check if user is trying to upvote their own book
    if (book.user_email === userEmail) {
      return res.status(403).json({ 
        success: false,
        error: "Cannot upvote your own book"
      });
    }
    
    // Initialize upvotes array if it doesn't exist
    if (!book.upvotes) {
      await booksCollection.updateOne(
        { _id: new ObjectId(bookId) },
        { $set: { upvotes: [], upvote: 0 } }
      );
    }
    
    // Add new upvote (allowing multiple upvotes from same user as per requirements)
    const result = await booksCollection.updateOne(
      { _id: new ObjectId(bookId) },
      { 
        $inc: { upvote: 1 },
        $push: { 
          upvotes: {
            userEmail: userEmail,
            userName: userName || 'Anonymous',
            upvotedAt: new Date()
          }
        }
      }
    );
    
    if (result.modifiedCount === 1) {
      const updatedBook = await booksCollection.findOne({ _id: new ObjectId(bookId) });
      console.log('Book upvoted successfully:', updatedBook.upvote);
      
      return res.status(200).json({
        success: true,
        book: updatedBook,
        message: "Upvote added successfully"
      });
    } else {
      return res.status(500).json({ 
        success: false, 
        error: "Failed to update upvote" 
      });
    }
  } catch (error) {
    console.error("Error upvoting book:", error);
    res.status(500).json({ 
      success: false,
      error: error.message 
    });
  }
});

app.post('/books',verifyFirebaseToken, async (req, res) => {
  try {
    const newBook = {
      ...req.body,
      upvote: 0,        
      upvotes: [],         
      createdAt: new Date()
    };
    
    const result = await booksCollection.insertOne(newBook);
    res.send(result); 
  } catch (error) {
    console.error("Error inserting book:", error);
    res.status(500).send({ error: "Failed to add the book." });
  }
});

    

 
  app.put('/books/:id', async(req, res) => {
  try {
    const id = req.params.id;
    const filter = { _id: new ObjectId(id) };
    const updatedBook = req.body;
    updatedBook.updatedAt = new Date();    
    const updatedDoc = {
      $set: updatedBook
    };
    const result = await booksCollection.updateOne(filter, updatedDoc);   
    if (result.matchedCount === 0) {
      return res.status(404).send({ error: "Book not found" });
    }
    
    res.send(result);
  } catch (error) {
    console.error("Error updating book:", error);
    res.status(500).send({ error: "Failed to update book" });
  }
});


  app.delete('/books/:id', async(req, res)=>{
    try {
      const id = req.params.id;
      const query ={_id: new ObjectId(id)}
      const result =await booksCollection.deleteOne(query);

      if (result.deletedCount === 1) {
          res.send({ success: true, message: "Listing deleted successfully" });
        } else {
          res.status(404).send({ success: false, message: "Listing not found" });
        }
      
    } catch (error) {
      res.status(500).send({ success: false, message: "Failed to delete listing" });
    }
  })
    


  // Reviews API
app.get('/reviews', async (req, res) => {
  try {
    const { book_id } = req.query;
    let query = {};
    
    if (book_id) {
      query.book_id = new ObjectId(book_id);
    }
    
    const cursor = reviewsCollection.find(query).sort({ created_at: -1 });
    const result = await cursor.toArray();
    res.send(result);
  } catch (error) {
    console.error("Error fetching reviews:", error);
    res.status(500).send({ error: "Failed to fetch reviews." });
  }
});

// Create a new review
app.post('/reviews', async (req, res) => {
  try {
    const { book_id, user_email, review_text, rating } = req.body;
 
    if (!book_id || !user_email || !review_text || !rating) {
      return res.status(400).send({ 
        error: "Missing required fields: book_id, user_email, review_text, and rating are required" 
      });
    }

    if (rating < 1 || rating > 5) {
      return res.status(400).send({ error: "Rating must be between 1 and 5" });
    }
    const existingReview = await reviewsCollection.findOne({
      book_id: new ObjectId(book_id),
      user_email: user_email
    });

    if (existingReview) {
      return res.status(400).send({ 
        error: "You have already reviewed this book. You can edit your existing review instead.",
        existing_review: existingReview 
      });
    }

    const newReview = {
      book_id: new ObjectId(book_id),
      user_email: user_email,
      review_text: review_text.trim(),
      rating: parseInt(rating),
      created_at: new Date(),
      updated_at: new Date()
    };

    const result = await reviewsCollection.insertOne(newReview);
    
    const createdReview = {
      _id: result.insertedId,
      ...newReview
    };

    res.status(201).send(createdReview);
  } catch (error) {
    console.error("Error creating review:", error);
    
    if (error.message.includes('ObjectId')) {
      return res.status(400).send({ error: "Invalid book_id format" });
    }
    
    res.status(500).send({ error: "Failed to create review" });
  }
});


// reading status


app.patch('/books/:id/reading-status', async (req, res) => {
  try {
    const bookId = req.params.id;
    const { reading_status, user_email } = req.body;
    
    if (!reading_status || !user_email) {
      return res.status(400).send({ 
        error: "Both reading_status and user_email are required" 
      });
    }

    const validStatuses = ["Want-to-Read", "Reading", "Read"];
    if (!validStatuses.includes(reading_status)) {
      return res.status(400).send({ 
        error: "Invalid reading status. Must be one of: Want-to-Read, Reading, Read" 
      });
    }

    const query = { _id: new ObjectId(bookId) };
    const book = await booksCollection.findOne(query);
    
    if (!book) {
      return res.status(404).send({ error: "Book not found" });
    }

  
    if (book.user_email !== user_email) {
      return res.status(403).send({ 
        error: "Only the book owner can update the reading status" 
      });
    }

 
    const validTransitions = {
      "Want-to-Read": "Reading",
      "Reading": "Read"
    };

    if (validTransitions[book.reading_status] !== reading_status && 
        book.reading_status !== reading_status) {
      return res.status(400).send({ 
        error: `Invalid status transition. Current status: ${book.reading_status}` 
      });
    }

    const update = { 
      $set: { 
        reading_status: reading_status,
        updatedAt: new Date() 
      } 
    };

    const result = await booksCollection.updateOne(query, update);
    
    if (result.matchedCount === 0) {
      return res.status(404).send({ error: "Book not found" });
    }

    const updatedBook = await booksCollection.findOne(query);
    res.send(updatedBook);
    
  } catch (error) {
    console.error("Error updating reading status:", error);
    res.status(500).send({ error: "Failed to update reading status" });
  }
});



// Update a review
app.put('/reviews/:id', async (req, res) => {
  try {
    const reviewId = req.params.id;
    const { review_text, rating } = req.body;
    
    if (!review_text && !rating) {
      return res.status(400).send({ error: "At least one field (review_text or rating) is required" });
    }
    
    const updateFields = {
      updated_at: new Date()
    };
    
    if (review_text) {
      updateFields.review_text = review_text.trim();
    }
    
    if (rating) {
      if (rating < 1 || rating > 5) {
        return res.status(400).send({ error: "Rating must be between 1 and 5" });
      }
      updateFields.rating = parseInt(rating);
    }
    
    const query = { _id: new ObjectId(reviewId) };
    const update = { $set: updateFields };
    
    const result = await reviewsCollection.updateOne(query, update);
    
    if (result.matchedCount === 0) {
      return res.status(404).send({ error: "Review not found" });
    }
    
    const updatedReview = await reviewsCollection.findOne(query);
    res.send(updatedReview);
  } catch (error) {
    console.error("Error updating review:", error);
    res.status(500).send({ error: "Failed to update review" });
  }
});

// Delete a review
app.delete('/reviews/:id', async (req, res) => {
  try {
    const reviewId = req.params.id;
    const query = { _id: new ObjectId(reviewId) };
    
    const result = await reviewsCollection.deleteOne(query);
    
    if (result.deletedCount === 0) {
      return res.status(404).send({ error: "Review not found" });
    }
    
    res.send({ success: true, message: "Review deleted successfully" });
  } catch (error) {
    console.error("Error deleting review:", error);
    res.status(500).send({ error: "Failed to delete review" });
  }
});


app.get('/reviews/stats/:book_id', async (req, res) => {
  try {
    const bookId = req.params.book_id;
    const query = { book_id: new ObjectId(bookId) };
    
    const reviews = await reviewsCollection.find(query).toArray();
    
    if (reviews.length === 0) {
      return res.send({
        book_id: bookId,
        total_reviews: 0,
        average_rating: 0,
        rating_distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
      });
    }
    
    const totalRating = reviews.reduce((sum, review) => sum + review.rating, 0);
    const averageRating = totalRating / reviews.length;
    
    const ratingDistribution = reviews.reduce((dist, review) => {
      dist[review.rating] = (dist[review.rating] || 0) + 1;
      return dist;
    }, { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });
    
    res.send({
      book_id: bookId,
      total_reviews: reviews.length,
      average_rating: Math.round(averageRating * 10) / 10,
      rating_distribution: ratingDistribution
    });
  } catch (error) {
    console.error("Error fetching review statistics:", error);
    res.status(500).send({ error: "Failed to fetch review statistics" });
  }
});

    // user API

    app.post("/books", verifyFirebaseToken, (req, res) => {
    res.json({ message: "Access granted", user: req.user });
   });  
   app.post("/users/token", verifyFirebaseToken, (req, res) => {
    res.json({ message: "Access granted", user: req.user });
   });
    app.get("/users", async(req, res) => {
      try {
        const cursor = userCollection.find();
        const result = await cursor.toArray();
        res.send(result)
      } catch (error) {
        console.error("Error fetching users:", error);
        res.status(500).send({ error: "Failed to fetch users." });
      }
    })

  
    app.get("/users/:email", async(req, res) => {
      try {
        const email = req.params.email;
        const query = { email: email };
        const result = await userCollection.findOne(query);
        
        if (result) {
          res.send(result);
        } else {
          res.status(404).send({ message: "User not found" });
        }
      } catch (error) {
        console.error("Error fetching user:", error);
        res.status(500).send({ error: "Failed to fetch user." });
      }
    })

   
    app.post('/users', async(req, res) => {
      try {
        const userProfile = req.body;
        
       
        const existingUser = await userCollection.findOne({ email: userProfile.email });
        
        if (existingUser) {
          return res.status(400).send({ error: "User already exists with this email." });
        }
        userProfile.registeredAt = new Date();
        
        const result = await userCollection.insertOne(userProfile);
        res.send(result);
      } catch (error) {
        console.error("Error creating user:", error);
        res.status(500).send({ error: "Failed to create user." });
      }
    })

    // Update user profile
    app.put('/users/:email', async(req, res) => {
      try {
        const email = req.params.email;
        const updateData = req.body;
        delete updateData.email;
        
       
        updateData.lastUpdated = new Date();
        
        const query = { email: email };
        const update = { $set: updateData };
        
        const result = await userCollection.updateOne(query, update);
        
        if (result.matchedCount === 0) {
          return res.status(404).send({ error: "User not found." });
        }
        
        res.send(result);
      } catch (error) {
        console.error("Error updating user:", error);
        res.status(500).send({ error: "Failed to update user." });
      }
    })

  
    // Delete user
    app.delete('/users/:email', async(req, res) => {
      try {
        const email = req.params.email;
        const query = { email: email };
        
        const result = await userCollection.deleteOne(query);
        
        if (result.deletedCount === 0) {
          return res.status(404).send({ error: "User not found." });
        }
        
        res.send({ message: "User deleted successfully", result });
      } catch (error) {
        console.error("Error deleting user:", error);
        res.status(500).send({ error: "Failed to delete user." });
      }
    })

   
    app.patch('/users/:email/login',verifyFirebaseToken, async(req, res) => {
      try {
        const email = req.params.email;
        const query = { email: email };
        const update = { 
          $set: { 
            lastSignInTime: new Date(),
            lastActivity: new Date()
          } 
        };
        
        const result = await userCollection.updateOne(query, update);
        
        if (result.matchedCount === 0) {
          return res.status(404).send({ error: "User not found." });
        }
        
        res.send(result);
      } catch (error) {
        console.error("Error updating login time:", error);
        res.status(500).send({ error: "Failed to update login time." });
      }
    })

    // Send a ping to confirm a successful connection
    // await client.db("admin").command({ ping: 1 });
    // console.log("Pinged your deployment. You successfully connected to MongoDB!");
  } finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}
run().catch(console.dir);

app.get("/", (req, res) => {
  res.send("Virtual Bookshelf API is running successfully!")
})

app.listen(port, () => {
  console.log(`Bookshelf API is running on port ${port}`)
})