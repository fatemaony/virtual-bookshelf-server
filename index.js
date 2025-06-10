const express = require('express');
const cors = require('cors');
require('dotenv').config();
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');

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

async function run() {
  try {
    // Connect the client to the server
    await client.connect();

    const booksCollection = client.db('virtual_bookshelf').collection('books');
    const userCollection = client.db('virtual_bookshelf').collection('users');

 
    app.get("/books", async(req, res) => {
      const cursor = booksCollection.find();
      const result = await cursor.toArray();
      res.send(result)
    })

    app.get('/books/:id', async(req, res) => {
      const id = req.params.id;
      const query = {_id: new ObjectId(id)}
      const result = await booksCollection.findOne(query);
      res.send(result)
    })

    app.post('/books', async (req, res) => {
      try {
        const newBook = req.body;
        newBook.upvotes = [];
        newBook.createdAt = new Date();
        
        const result = await booksCollection.insertOne(newBook);
        res.send(result); 
      } catch (error) {
        console.error("Error inserting book:", error);
        res.status(500).send({ error: "Failed to add the book." });
      }
    });

    app.post('/books/:id/upvote', async (req, res) => {
      try {
        const bookId = req.params.id;
        const { userEmail, userName } = req.body;
        
        if (!userEmail) {
          return res.status(400).send({ error: "User email is required" });
        }

        const query = { _id: new ObjectId(bookId) };
        const book = await booksCollection.findOne(query);
        
        if (!book) {
          return res.status(404).send({ error: "Book not found" });
        }

       
        if (book.addedBy === userEmail) {
          return res.status(403).send({ error: "Cannot upvote your own book" });
        }
        if (!book.upvotes) {
          book.upvotes = [];
        }


        const upvote = {
          userEmail: userEmail,
          userName: userName,
          upvotedAt: new Date()
        };

        const update = {
          $push: { upvotes: upvote },
          $set: { lastUpvotedAt: new Date() }
        };

        const result = await booksCollection.updateOne(query, update);
        
        if (result.matchedCount === 0) {
          return res.status(404).send({ error: "Book not found" });
        }

        const updatedBook = await booksCollection.findOne(query);
        res.send(updatedBook);
        
      } catch (error) {
        console.error("Error upvoting book:", error);
        res.status(500).send({ error: "Failed to upvote book" });
      }
    });

  
    app.get('/books/:id/upvotes', async (req, res) => {
      try {
        const bookId = req.params.id;
        const query = { _id: new ObjectId(bookId) };
        const book = await booksCollection.findOne(query, { 
          projection: { upvotes: 1, title: 1 } 
        });
        
        if (!book) {
          return res.status(404).send({ error: "Book not found" });
        }

        const upvoteStats = {
          bookId: bookId,
          title: book.title,
          totalUpvotes: book.upvotes?.length || 0,
          upvotes: book.upvotes || [],
          uniqueUsers: [...new Set((book.upvotes || []).map(u => u.userEmail))].length
        };

        res.send(upvoteStats);
      } catch (error) {
        console.error("Error fetching upvote stats:", error);
        res.status(500).send({ error: "Failed to fetch upvote statistics" });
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
    

    // user API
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

   
    app.patch('/users/:email/login', async(req, res) => {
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
    await client.db("admin").command({ ping: 1 });
    console.log("Pinged your deployment. You successfully connected to MongoDB!");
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