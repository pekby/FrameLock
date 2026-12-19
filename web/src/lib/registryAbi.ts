// Otomatik üretildi: contracts/scripts/compile.mjs — elle düzenlemeyin.
export const registryAbi = [
  {
    "inputs": [],
    "name": "AlreadyAcked",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "AlreadyReturned",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "AssetMismatch",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "BadKind",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "HandoverOpen",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "NotClosed",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "NotHandover",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "NotOwner",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "RootMismatch",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "SelfAck",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "SessionClosed",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "SessionExists",
    "type": "error"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "bytes32",
        "name": "sid",
        "type": "bytes32"
      },
      {
        "indexed": true,
        "internalType": "address",
        "name": "by",
        "type": "address"
      },
      {
        "indexed": false,
        "internalType": "bytes32",
        "name": "rootHash",
        "type": "bytes32"
      }
    ],
    "name": "Acknowledged",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "bytes32",
        "name": "sid",
        "type": "bytes32"
      },
      {
        "indexed": false,
        "internalType": "uint32",
        "name": "count",
        "type": "uint32"
      },
      {
        "indexed": false,
        "internalType": "bytes32",
        "name": "rootHash",
        "type": "bytes32"
      }
    ],
    "name": "Closed",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "bytes32",
        "name": "sid",
        "type": "bytes32"
      },
      {
        "indexed": true,
        "internalType": "address",
        "name": "owner",
        "type": "address"
      },
      {
        "indexed": true,
        "internalType": "bytes32",
        "name": "assetRef",
        "type": "bytes32"
      },
      {
        "indexed": false,
        "internalType": "uint8",
        "name": "kind",
        "type": "uint8"
      },
      {
        "indexed": false,
        "internalType": "bytes32",
        "name": "pair",
        "type": "bytes32"
      },
      {
        "indexed": false,
        "internalType": "string",
        "name": "mimeType",
        "type": "string"
      }
    ],
    "name": "Opened",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "bytes32",
        "name": "sid",
        "type": "bytes32"
      },
      {
        "indexed": true,
        "internalType": "uint32",
        "name": "index",
        "type": "uint32"
      },
      {
        "indexed": false,
        "internalType": "bytes32",
        "name": "chunkHash",
        "type": "bytes32"
      },
      {
        "indexed": false,
        "internalType": "uint32",
        "name": "size",
        "type": "uint32"
      },
      {
        "indexed": false,
        "internalType": "uint64",
        "name": "challengeBlock",
        "type": "uint64"
      }
    ],
    "name": "Sealed",
    "type": "event"
  },
  {
    "inputs": [],
    "name": "IADE",
    "outputs": [
      {
        "internalType": "uint8",
        "name": "",
        "type": "uint8"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "TESLIM",
    "outputs": [
      {
        "internalType": "uint8",
        "name": "",
        "type": "uint8"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "bytes32",
        "name": "sid",
        "type": "bytes32"
      },
      {
        "internalType": "bytes32",
        "name": "rootHash",
        "type": "bytes32"
      }
    ],
    "name": "acknowledge",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "bytes32",
        "name": "sid",
        "type": "bytes32"
      },
      {
        "internalType": "uint32",
        "name": "count",
        "type": "uint32"
      },
      {
        "internalType": "bytes32",
        "name": "rootHash",
        "type": "bytes32"
      }
    ],
    "name": "close",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "bytes32",
        "name": "sid",
        "type": "bytes32"
      },
      {
        "internalType": "uint8",
        "name": "kind",
        "type": "uint8"
      },
      {
        "internalType": "bytes32",
        "name": "assetRef",
        "type": "bytes32"
      },
      {
        "internalType": "bytes32",
        "name": "pairSid",
        "type": "bytes32"
      },
      {
        "internalType": "string",
        "name": "mimeType",
        "type": "string"
      }
    ],
    "name": "open",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "bytes32",
        "name": "sid",
        "type": "bytes32"
      },
      {
        "internalType": "uint32",
        "name": "index",
        "type": "uint32"
      },
      {
        "internalType": "bytes32",
        "name": "chunkHash",
        "type": "bytes32"
      },
      {
        "internalType": "uint32",
        "name": "size",
        "type": "uint32"
      },
      {
        "internalType": "uint64",
        "name": "challengeBlock",
        "type": "uint64"
      }
    ],
    "name": "seal",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "bytes32",
        "name": "",
        "type": "bytes32"
      }
    ],
    "name": "sessions",
    "outputs": [
      {
        "internalType": "address",
        "name": "owner",
        "type": "address"
      },
      {
        "internalType": "uint8",
        "name": "kind",
        "type": "uint8"
      },
      {
        "internalType": "bool",
        "name": "closed",
        "type": "bool"
      },
      {
        "internalType": "uint32",
        "name": "count",
        "type": "uint32"
      },
      {
        "internalType": "uint48",
        "name": "openBlock",
        "type": "uint48"
      },
      {
        "internalType": "address",
        "name": "ackBy",
        "type": "address"
      },
      {
        "internalType": "uint48",
        "name": "closeBlock",
        "type": "uint48"
      },
      {
        "internalType": "bytes32",
        "name": "assetRef",
        "type": "bytes32"
      },
      {
        "internalType": "bytes32",
        "name": "pair",
        "type": "bytes32"
      },
      {
        "internalType": "bytes32",
        "name": "root",
        "type": "bytes32"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  }
] as const
