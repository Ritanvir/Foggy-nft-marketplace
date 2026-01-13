// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/* =========================
   OpenZeppelin imports
========================= */
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/* =========================
   ERC20 – FoggyToken
========================= */
contract FoggyToken is ERC20, Ownable {
    constructor() ERC20("Foggy Token", "FOGGY") Ownable(msg.sender) {
        _mint(msg.sender, 1_000_000 ether);
    }

    function mint(address to, uint256 amount) external onlyOwner {
        _mint(to, amount);
    }
}

/* =========================
   ERC721 – FoggyNFT
========================= */
contract FoggyNFT is ERC721, Ownable {
    uint256 private _tokenIdCounter;

    uint256 public mintPrice = 10 ether; // price in FOGGY token
    FoggyToken public foggyToken;

    mapping(uint256 => string) private _tokenURIs;

    constructor(address foggyTokenAddress)
        ERC721("Foggy NFT", "FOGGYNFT")
        Ownable(msg.sender)
    {
        foggyToken = FoggyToken(foggyTokenAddress);
    }

    function mintWithURI(string calldata uri) external {
        require(bytes(uri).length > 0, "Empty URI");

        // take FOGGY payment
        require(
            foggyToken.transferFrom(msg.sender, owner(), mintPrice),
            "FOGGY payment failed"
        );

        _tokenIdCounter++;
        uint256 tokenId = _tokenIdCounter;

        _safeMint(msg.sender, tokenId);
        _tokenURIs[tokenId] = uri;
    }

    function tokenURI(uint256 tokenId)
        public
        view
        override
        returns (string memory)
    {
        _requireOwned(tokenId);
        return _tokenURIs[tokenId];
    }

    function totalMinted() external view returns (uint256) {
        return _tokenIdCounter;
    }
}

/* =========================
   Marketplace – HB_Marketplace
========================= */
contract HB_Marketplace is Ownable {
    constructor() Ownable(msg.sender) {}

    struct Listing {
        address seller;
        address nft;
        uint256 tokenId;
        uint256 price; // in wei (ETH)
        bool sold;
    }

    uint256 public listingCount;
    mapping(uint256 => Listing) public listings;

    event Listed(
        uint256 indexed listingId,
        address indexed seller,
        address indexed nft,
        uint256 tokenId,
        uint256 price
    );

    event Bought(
        uint256 indexed listingId,
        address indexed buyer
    );

    /* =========================
       Create Listing (ERC721)
       ❗ NOT payable
    ========================= */
    function createListingERC721(
        address nft,
        uint256 tokenId,
        uint256 price
    ) external {
        require(price > 0, "Price must be > 0");

        IERC721 token = IERC721(nft);

        require(
            token.ownerOf(tokenId) == msg.sender,
            "Not token owner"
        );

        require(
            token.getApproved(tokenId) == address(this)
                || token.isApprovedForAll(msg.sender, address(this)),
            "Marketplace not approved"
        );

        // transfer NFT to marketplace escrow
        token.transferFrom(msg.sender, address(this), tokenId);

        listingCount++;

        listings[listingCount] = Listing({
            seller: msg.sender,
            nft: nft,
            tokenId: tokenId,
            price: price,
            sold: false
        });

        emit Listed(listingCount, msg.sender, nft, tokenId, price);
    }

    /* =========================
       Buy Listing
       ❗ payable
    ========================= */
    function buy(uint256 listingId) external payable {
        Listing storage l = listings[listingId];

        require(!l.sold, "Already sold");
        require(l.price > 0, "Invalid listing");
        require(msg.value == l.price, "Wrong ETH amount");

        l.sold = true;

        // pay seller
        payable(l.seller).transfer(msg.value);

        // send NFT to buyer
        IERC721(l.nft).transferFrom(
            address(this),
            msg.sender,
            l.tokenId
        );

        emit Bought(listingId, msg.sender);
    }
}
