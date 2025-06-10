const express = require('express');
const cors = require('cors');
require('dotenv').config();
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');


const app= express()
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
    // Connect the client to the server	(optional starting in v4.7)
    await client.connect();

    const booksCollection = client.db('virtual_bookshelf').collection('books');
    const userCollection = client.db('virtual_bookshelf').collection('users')

    app.get("/books",async(req, res)=>{
      const cursor = booksCollection.find();
      const result = await cursor.toArray();
      res.send(result)

    })
    app.get("/users", async(req, res)=>{
      const cursor =userCollection.find();
      const result = await cursor.toArray();
      res.send(result)

    })

    app.get('/books/:id',async(req, res)=>{
      const id = req.params.id;
      const query = {_id: new ObjectId(id)}
      const result = await booksCollection.findOne(query);
      res.send(result)
    })

  app.post('/books', async (req, res) => {
  try {
    const newBook = req.body;
    const result = await booksCollection.insertOne(newBook);
    res.send(result); 
  } catch (error) {
    console.error("Error inserting book:", error);
    res.status(500).send({ error: "Failed to add the book." });
  }
});

  app.post('/users', async(req, res)=>{
      const userProfile = req.body;
      const result = await userCollection.insertOne(userProfile);
      res.send(result);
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



app.get("/",(req, res)=>{
  res.send("virtual bookshelf is getting ready")
})
app.listen(port , ()=>{
  console.log(`bookshelf is running on port ${port}`)
})