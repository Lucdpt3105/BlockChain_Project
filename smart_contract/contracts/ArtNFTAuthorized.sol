// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";

/// @notice Next deployment only. The existing ArtNFT contract remains unchanged.
contract ArtNFTAuthorized is ERC721URIStorage, Ownable, EIP712 {
    bytes32 private constant MINT_TYPEHASH = keccak256(
        "MintAuthorization(address recipient,bytes32 artworkId,bytes32 metadataHash,bytes32 artworkSha256,uint256 nonce,uint256 deadline)"
    );

    address public mintSigner;
    uint256 private _nextTokenId;
    mapping(uint256 => bool) public usedNonces;

    event ArtworkMinted(uint256 indexed tokenId, address indexed artist, string tokenURI);
    event MintSignerChanged(address indexed previousSigner, address indexed newSigner);

    constructor(address initialOwner, address initialSigner)
        ERC721("ArtMarket NFT", "ART")
        Ownable(initialOwner)
        EIP712("KRYPT ArtNFT", "1")
    {
        require(initialSigner != address(0), "Invalid signer");
        mintSigner = initialSigner;
    }

    function setMintSigner(address newSigner) external onlyOwner {
        require(newSigner != address(0), "Invalid signer");
        emit MintSignerChanged(mintSigner, newSigner);
        mintSigner = newSigner;
    }

    function mintArtworkAuthorized(
        address recipient,
        bytes32 artworkId,
        string calldata metadataURI,
        bytes32 artworkSha256,
        uint256 nonce,
        uint256 deadline,
        bytes calldata signature
    ) external returns (uint256) {
        require(msg.sender == recipient && recipient != address(0), "Recipient must mint");
        require(block.timestamp <= deadline, "Authorization expired");
        require(!usedNonces[nonce], "Nonce already used");
        require(bytes(metadataURI).length != 0 && artworkId != bytes32(0) && artworkSha256 != bytes32(0), "Invalid artwork");
        bytes32 digest = _hashTypedDataV4(keccak256(abi.encode(
            MINT_TYPEHASH, recipient, artworkId, keccak256(bytes(metadataURI)), artworkSha256, nonce, deadline
        )));
        require(ECDSA.recover(digest, signature) == mintSigner, "Invalid mint authorization");
        usedNonces[nonce] = true;
        uint256 tokenId = ++_nextTokenId;
        _safeMint(recipient, tokenId);
        _setTokenURI(tokenId, metadataURI);
        emit ArtworkMinted(tokenId, recipient, metadataURI);
        return tokenId;
    }

    function totalSupply() external view returns (uint256) { return _nextTokenId; }
}
