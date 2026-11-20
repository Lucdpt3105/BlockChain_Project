// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title ArtNFT
 * @dev Hợp đồng đúc và quản lý tác phẩm nghệ thuật dưới dạng NFT (ERC-721).
 * Mỗi bức tranh/ảnh được gắn với một tokenURI trỏ tới metadata lưu trên IPFS (Pinata).
 */
contract ArtNFT is ERC721URIStorage, Ownable {
    uint256 private _nextTokenId;

    event ArtworkMinted(
        uint256 indexed tokenId,
        address indexed artist,
        string tokenURI
    );

    constructor(address initialOwner) 
        ERC721("ArtMarket NFT", "ART") 
        Ownable(initialOwner) 
    {}

    /**
     * @notice Đúc (mint) một tác phẩm tranh/ảnh mới
     * @param recipient Địa chỉ ví nhận NFT (thường là tác giả)
     * @param metadataURI Đường dẫn IPFS chứa thông tin mô tả và ảnh gốc (ipfs://...)
     * @return tokenId ID duy nhất của tác phẩm vừa đúc
     */
    function mintArtwork(address recipient, string memory metadataURI) 
        public 
        returns (uint256) 
    {
        require(recipient != address(0), "Invalid recipient address");
        require(bytes(metadataURI).length > 0, "Metadata URI cannot be empty");

        _nextTokenId++;
        uint256 newItemId = _nextTokenId;

        _safeMint(recipient, newItemId);
        _setTokenURI(newItemId, metadataURI);

        emit ArtworkMinted(newItemId, recipient, metadataURI);

        return newItemId;
    }

    /**
     * @notice Lấy tổng số lượng tác phẩm đã được đúc
     */
    function totalSupply() external view returns (uint256) {
        return _nextTokenId;
    }
}

